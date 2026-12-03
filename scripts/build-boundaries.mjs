#!/usr/bin/env node
/**
 * Match GADM India L3 (taluk) polygons to app taluka / district-only ids and
 * write a compact public/data/admin-boundaries.json for catchment distances.
 *
 * Source: data/raw/gadm41_IND_3.simplified.json (mapshaper DP ~8% of GADM 4.1 IND_3).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const rawSimplified = path.join(root, "data", "raw", "gadm41_IND_3.simplified.json");
const outDir = path.join(root, "public", "data");

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function writeJson(p, data) {
  fs.writeFileSync(p, JSON.stringify(data));
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInGeom(lon, lat, geom) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  for (const poly of polys) {
    if (!poly?.length) continue;
    if (!pointInRing(lon, lat, poly[0])) continue;
    let inHole = false;
    for (let h = 1; h < poly.length; h++) {
      if (pointInRing(lon, lat, poly[h])) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return true;
  }
  return false;
}

function geomBbox(geom) {
  let minx = Infinity;
  let miny = Infinity;
  let maxx = -Infinity;
  let maxy = -Infinity;
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  for (const poly of polys) {
    for (const ring of poly) {
      for (const [x, y] of ring) {
        if (x < minx) minx = x;
        if (y < miny) miny = y;
        if (x > maxx) maxx = x;
        if (y > maxy) maxy = y;
      }
    }
  }
  return [round5(minx), round5(miny), round5(maxx), round5(maxy)];
}

function round5(n) {
  return Math.round(n * 1e5) / 1e5;
}

function packGeom(geom) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  const out = [];
  for (const poly of polys) {
    const flat = [];
    for (const [x, y] of poly[0]) {
      flat.push(Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4);
    }
    if (flat.length >= 4 && flat[0] === flat.at(-2) && flat[1] === flat.at(-1)) {
      flat.pop();
      flat.pop();
    }
    out.push(flat);
  }
  return out;
}

export function buildAdminBoundaries({ gadm, talukas, districts }) {
  const cells = new Map();
  for (let i = 0; i < gadm.features.length; i++) {
    const f = gadm.features[i];
    const bb = geomBbox(f.geometry);
    f._bb = bb;
    const x0 = Math.floor(bb[0]);
    const x1 = Math.floor(bb[2]);
    const y0 = Math.floor(bb[1]);
    const y1 = Math.floor(bb[3]);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        const key = `${gx},${gy}`;
        const list = cells.get(key);
        if (list) list.push(i);
        else cells.set(key, [i]);
      }
    }
  }

  function findFeat(lon, lat) {
    const list = cells.get(`${Math.floor(lon)},${Math.floor(lat)}`) || [];
    for (const i of list) {
      const f = gadm.features[i];
      const bb = f._bb;
      if (lon < bb[0] || lon > bb[2] || lat < bb[1] || lat > bb[3]) continue;
      if (pointInGeom(lon, lat, f.geometry)) return f;
    }
    return null;
  }

  const byGid2 = new Map();
  for (const f of gadm.features) {
    const gid2 = f.properties.GID_2;
    const list = byGid2.get(gid2);
    if (list) list.push(f);
    else byGid2.set(gid2, [f]);
  }

  const areas = {};
  const totals = { taluka: 0, district: 0, missDistrict: 0 };

  for (const t of talukas.talukas) {
    const f = findFeat(t.lon, t.lat);
    if (!f) continue;
    areas[t.id] = {
      k: "t",
      g: f.properties.GID_3,
      b: f._bb,
      r: packGeom(f.geometry),
    };
    totals.taluka += 1;
  }

  const coveredDistricts = new Set(talukas.talukas.map((t) => t.districtId));
  for (const d of districts) {
    if (coveredDistricts.has(d.id)) continue;
    const f = findFeat(d.lon, d.lat);
    if (!f) {
      totals.missDistrict += 1;
      continue;
    }
    const siblings = byGid2.get(f.properties.GID_2) || [f];
    const rings = [];
    let minx = Infinity;
    let miny = Infinity;
    let maxx = -Infinity;
    let maxy = -Infinity;
    for (const s of siblings) {
      rings.push(...packGeom(s.geometry));
      const bb = s._bb || geomBbox(s.geometry);
      if (bb[0] < minx) minx = bb[0];
      if (bb[1] < miny) miny = bb[1];
      if (bb[2] > maxx) maxx = bb[2];
      if (bb[3] > maxy) maxy = bb[3];
    }
    areas[d.id] = {
      k: "d",
      g: f.properties.GID_2,
      b: [round5(minx), round5(miny), round5(maxx), round5(maxy)],
      r: rings,
    };
    totals.district += 1;
  }

  return {
    version: 1,
    source: "GADM 4.1 India level-3 (taluk), simplified ~8% DP",
    note: "Taluka polygons matched by centroid point-in-polygon; district-only rows use union of L3 under GID_2. Keys are app area ids.",
    totals: { ...totals, areas: Object.keys(areas).length },
    areas,
  };
}

export function buildBoundariesMain() {
  if (!fs.existsSync(rawSimplified)) {
    console.warn("skip admin-boundaries: missing", rawSimplified);
    return null;
  }
  const gadm = readJson(rawSimplified);
  const talukas = readJson(path.join(outDir, "talukas.json"));
  const biomass = readJson(path.join(outDir, "biomass.json"));
  const pack = buildAdminBoundaries({
    gadm,
    talukas,
    districts: biomass.districts,
  });
  const outPath = path.join(outDir, "admin-boundaries.json");
  writeJson(outPath, pack);
  const mb = (fs.statSync(outPath).size / 1e6).toFixed(2);
  console.log("wrote", outPath, `(${mb} MB)`, pack.totals);
  return pack;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) buildBoundariesMain();
