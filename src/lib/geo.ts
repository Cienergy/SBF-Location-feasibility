export function haversineKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function roadDistanceKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
  roadFactor = 1.3
): number {
  return haversineKm(a, b) * roadFactor;
}

export function parseCoords(text: string): { lat: number; lon: number } | null {
  const m = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

export function fmt(n: number | null | undefined, digits = 1): string {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: digits });
}

/** Approx India frame used by the map when no site is focused. */
export const INDIA_BOUNDS: [[number, number], [number, number]] = [
  [6.5, 68.0],
  [37.2, 97.5],
];

export const INDIA_CENTER: [number, number] = [22.5, 79];

/** Normalize state labels for matching biomass names ↔ geojson NAME_1. */
export function normalizeStateName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^the /, "");
}

export function statesMatch(a: string, b: string): boolean {
  const na = normalizeStateName(a);
  const nb = normalizeStateName(b);
  if (na === nb) return true;
  // GeoJSON uses shorter island / UT labels.
  if (na.includes(nb) || nb.includes(na)) return true;
  const aliases: Record<string, string[]> = {
    "andaman and nicobar islands": ["andaman and nicobar"],
    "dadra and nagar haveli and daman and diu": [
      "dadra and nagar haveli",
      "daman and diu",
    ],
    "jammu and kashmir": ["jammu and kashmir"],
  };
  for (const [canon, alts] of Object.entries(aliases)) {
    const group = [canon, ...alts];
    if (group.includes(na) && group.includes(nb)) return true;
  }
  return false;
}

/** Great-circle ring for catchment outline (matches biomass-intelligence). */
export function circleRing(
  lon: number,
  lat: number,
  radiusKm: number,
  steps = 72
): [number, number][] {
  const coords: [number, number][] = [];
  const earth = 6371;
  for (let i = 0; i <= steps; i++) {
    const bearing = (i * 360) / steps;
    const br = (bearing * Math.PI) / 180;
    const lat1 = (lat * Math.PI) / 180;
    const lon1 = (lon * Math.PI) / 180;
    const ang = radiusKm / earth;
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(ang) + Math.cos(lat1) * Math.sin(ang) * Math.cos(br)
    );
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(br) * Math.sin(ang) * Math.cos(lat1),
        Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2)
      );
    coords.push([(lat2 * 180) / Math.PI, (lon2 * 180) / Math.PI]);
  }
  return coords;
}
