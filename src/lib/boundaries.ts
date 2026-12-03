import { haversineKm } from "./geo";

export type AdminAreaBoundary = {
  /** t = taluka, d = district-only */
  k: "t" | "d";
  /** GADM id */
  g: string;
  /** bbox [minLon, minLat, maxLon, maxLat] */
  b: [number, number, number, number];
  /** Outer rings as flat [lon, lat, lon, lat, ...] arrays */
  r: number[][];
};

export type AdminBoundaries = {
  version: number;
  source?: string;
  note?: string;
  totals?: Record<string, number>;
  areas: Record<string, AdminAreaBoundary>;
};

function pointInFlatRing(lon: number, lat: number, flat: number[]): boolean {
  let inside = false;
  const n = flat.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = flat[i * 2];
    const yi = flat[i * 2 + 1];
    const xj = flat[j * 2];
    const yj = flat[j * 2 + 1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInArea(lon: number, lat: number, area: AdminAreaBoundary): boolean {
  for (const ring of area.r) {
    if (ring.length >= 6 && pointInFlatRing(lon, lat, ring)) return true;
  }
  return false;
}

/** Min distance (km) from origin to a lon/lat segment, equirectangular local frame. */
function distToSegmentKm(
  origin: { lat: number; lon: number },
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number
): number {
  const lat0 = ((origin.lat + lat1 + lat2) / 3) * (Math.PI / 180);
  const cos = Math.cos(lat0);
  const x0 = origin.lon * cos;
  const y0 = origin.lat;
  const x1 = lon1 * cos;
  const y1 = lat1;
  const x2 = lon2 * cos;
  const y2 = lat2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((x0 - x1) * dx + (y0 - y1) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  // convert back approx
  const plat = py;
  const plon = cos !== 0 ? px / cos : lon1;
  return haversineKm(origin, { lat: plat, lon: plon });
}

function distToRingKm(origin: { lat: number; lon: number }, flat: number[]): number {
  const n = Math.floor(flat.length / 2);
  if (n < 2) return Infinity;
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const d = distToSegmentKm(
      origin,
      flat[i * 2],
      flat[i * 2 + 1],
      flat[j * 2],
      flat[j * 2 + 1]
    );
    if (d < best) best = d;
  }
  return best;
}

/**
 * Great-circle distance (km) from a point to an admin area polygon.
 * Returns 0 when the point lies inside any ring.
 */
export function distanceToBoundaryKm(
  origin: { lat: number; lon: number },
  area: AdminAreaBoundary | null | undefined
): number | null {
  if (!area?.r?.length) return null;
  const [minLon, minLat, maxLon, maxLat] = area.b;
  // Quick reject using bbox corner distance is handled by caller; still clamp inside check.
  if (pointInArea(origin.lon, origin.lat, area)) return 0;

  // If origin is outside bbox, distance is at least to nearest bbox edge point (lower bound),
  // but we still need exact ring distance for ranking.
  let best = Infinity;
  for (const ring of area.r) {
    if (ring.length < 6) continue;
    const d = distToRingKm(origin, ring);
    if (d < best) best = d;
  }
  if (!Number.isFinite(best)) {
    // fallback: bbox centre
    return haversineKm(origin, {
      lat: (minLat + maxLat) / 2,
      lon: (minLon + maxLon) / 2,
    });
  }
  return best;
}

/** Bbox may be farther than radius — skip exact ring work. */
export function bboxMayIntersectRadius(
  origin: { lat: number; lon: number },
  bbox: [number, number, number, number],
  radiusKm: number
): boolean {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const clon = Math.min(Math.max(origin.lon, minLon), maxLon);
  const clat = Math.min(Math.max(origin.lat, minLat), maxLat);
  return haversineKm(origin, { lat: clat, lon: clon }) <= radiusKm;
}

/**
 * Road-adjusted distance to a biomass area: prefer GADM polygon, else HQ point.
 */
export function areaDistanceKm(
  origin: { lat: number; lon: number },
  area: { id: string; lat: number; lon: number },
  boundaries: AdminBoundaries | null | undefined,
  roadFactor = 1.3
): number {
  const poly = boundaries?.areas?.[area.id];
  if (poly) {
    const d = distanceToBoundaryKm(origin, poly);
    if (d != null) return d * roadFactor;
  }
  return haversineKm(origin, { lat: area.lat, lon: area.lon }) * roadFactor;
}
