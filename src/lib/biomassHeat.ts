/** Green surplus heatmap — same ramp / mercator approach as biomass-intelligence CatchmentMap. */

export type HeatPoint = { lat: number; lon: number; surplusKtpa: number };

// t, r, g, b, a — alpha stays low so place names under the shade stay readable.
const HEAT_RAMP: [number, number, number, number, number][] = [
  [0, 220, 252, 231, 0],
  [0.12, 167, 243, 208, 0.2],
  [0.4, 52, 211, 153, 0.3],
  [0.7, 22, 163, 74, 0.38],
  [1, 20, 83, 45, 0.46],
];

function rampSample(stops: [number, number, number, number, number][], t: number) {
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const a = stops[i - 1];
      const b = stops[i];
      const f = (t - a[0]) / (b[0] - a[0]);
      return [
        t,
        a[1] + (b[1] - a[1]) * f,
        a[2] + (b[2] - a[2]) * f,
        a[3] + (b[3] - a[3]) * f,
        a[4] + (b[4] - a[4]) * f,
      ] as const;
    }
  }
  return stops[stops.length - 1];
}

function rampColor(t: number): [number, number, number, number] {
  const [, r, g, b, a] = rampSample(HEAT_RAMP, t);
  return [r, g, b, a];
}

const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const mercLat = (y: number) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * (180 / Math.PI);

export type HeatBounds = {
  south: number;
  west: number;
  north: number;
  east: number;
};

/**
 * Smooth surplus surface over a geographic bbox (India frame or catchment).
 * Rows follow web mercator so Leaflet image overlays stretch correctly.
 */
export function renderSurplusHeat(
  points: HeatPoint[],
  bounds: HeatBounds,
  opts?: { size?: number; clipCircle?: { lat: number; lon: number; radiusKm: number } }
): { url: string } & HeatBounds {
  const N = opts?.size ?? 384;
  const { south, west, north, east } = bounds;
  const empty = { url: "", south, west, north, east };
  if (!points.length || north <= south || east <= west) return empty;

  const midLat = (south + north) / 2;
  const kmLat = 110.57;
  const kmLon = 111.32 * Math.cos((midLat * Math.PI) / 180);
  const widthKm = Math.max(1, (east - west) * kmLon);
  const heightKm = Math.max(1, (north - south) * kmLat);
  const yN = mercY(north);
  const yS = mercY(south);

  const xKm = new Float32Array(N);
  const yKm = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const lon = west + ((east - west) * (i + 0.5)) / N;
    xKm[i] = (lon - (west + east) / 2) * kmLon;
  }
  for (let j = 0; j < N; j++) {
    const lat = mercLat(yN + ((yS - yN) * (j + 0.5)) / N);
    yKm[j] = (lat - midLat) * kmLat;
  }

  const values = points.map((p) => p.surplusKtpa).sort((a, b) => a - b);
  const max = Math.max(1, values[Math.floor(0.95 * Math.max(values.length - 1, 0))] ?? 1);
  const span = Math.max(widthKm, heightKm);
  const sigma = Math.min(80, Math.max(12, span * 0.045));
  const reach = sigma * 3;
  const field = new Float32Array(N * N);

  const cx = opts?.clipCircle
    ? (opts.clipCircle.lon - (west + east) / 2) * kmLon
    : 0;
  const cy = opts?.clipCircle ? (opts.clipCircle.lat - midLat) * kmLat : 0;
  const clipR = opts?.clipCircle?.radiusKm ?? 0;

  for (const p of points) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || p.surplusKtpa <= 0) continue;
    const w = Math.min(1, p.surplusKtpa / max);
    if (w <= 0) continue;
    const ux = (p.lon - (west + east) / 2) * kmLon;
    const uy = (p.lat - midLat) * kmLat;
    for (let j = 0; j < N; j++) {
      const dy = yKm[j] - uy;
      if (Math.abs(dy) > reach) continue;
      for (let i = 0; i < N; i++) {
        const dx = xKm[i] - ux;
        if (Math.abs(dx) > reach) continue;
        field[j * N + i] += w * Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
      }
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = N;
  canvas.height = N;
  const ctx = canvas.getContext("2d");
  if (!ctx) return empty;
  const img = ctx.createImageData(N, N);
  const pxKm = span / N;

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      let edge = 1;
      if (clipR > 0) {
        const dist = Math.hypot(xKm[i] - cx, yKm[j] - cy);
        edge = Math.min(1, Math.max(0, (clipR - dist) / (pxKm * 1.5)));
        if (edge <= 0) continue;
      }
      const t = 1 - Math.exp(-1.1 * field[j * N + i]);
      if (t < 0.02) continue;
      const [r, g, b, a] = rampColor(t);
      const k = (j * N + i) * 4;
      img.data[k] = r;
      img.data[k + 1] = g;
      img.data[k + 2] = b;
      img.data[k + 3] = Math.round(255 * a * edge);
    }
  }
  ctx.putImageData(img, 0, 0);
  return { url: canvas.toDataURL("image/png"), south, west, north, east };
}

export function indiaHeatBounds(): HeatBounds {
  return { south: 6.5, west: 68.0, north: 37.2, east: 97.5 };
}

export function pointsBounds(points: HeatPoint[], padDeg = 0.6): HeatBounds {
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;
  for (const p of points) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
    west = Math.min(west, p.lon);
    east = Math.max(east, p.lon);
  }
  if (!Number.isFinite(south)) return indiaHeatBounds();
  return {
    south: south - padDeg,
    west: west - padDeg,
    north: north + padDeg,
    east: east + padDeg,
  };
}
