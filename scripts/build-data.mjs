#!/usr/bin/env node
/**
 * Build public/data/*.json for the location feasibility tool.
 * Sources: Project uploads + biomass-intelligence processed layers + boiler catalog.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const XLSX = require("xlsx");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const raw = path.join(root, "data", "raw");
const outDir = path.join(root, "public", "data");

const STATE_CODES = {
  AN: "Andaman And Nicobar Islands",
  AP: "Andhra Pradesh",
  AR: "Arunachal Pradesh",
  AS: "Assam",
  BR: "Bihar",
  CH: "Chandigarh",
  CG: "Chhattisgarh",
  DN: "Dadra And Nagar Haveli And Daman And Diu",
  DD: "Dadra And Nagar Haveli And Daman And Diu",
  DL: "Delhi",
  GA: "Goa",
  GJ: "Gujarat",
  HR: "Haryana",
  HP: "Himachal Pradesh",
  JK: "Jammu And Kashmir",
  JH: "Jharkhand",
  KA: "Karnataka",
  KL: "Kerala",
  LA: "Ladakh",
  LD: "Lakshadweep",
  MP: "Madhya Pradesh",
  MH: "Maharashtra",
  MN: "Manipur",
  ML: "Meghalaya",
  MZ: "Mizoram",
  NL: "Nagaland",
  OD: "Odisha",
  OR: "Odisha",
  PB: "Punjab",
  PY: "Puducherry",
  RJ: "Rajasthan",
  SK: "Sikkim",
  TN: "Tamil Nadu",
  TS: "Telangana",
  TG: "Telangana",
  TR: "Tripura",
  UP: "Uttar Pradesh",
  UK: "Uttarakhand",
  UA: "Uttarakhand",
  WB: "West Bengal",
};

/** iFOREST 2025 process-boiler stock + inspectorate notes (from Biomass-availability-tool catalog). */
const BOILER_CATALOG = [
  { state_code: "AP", state: "Andhra Pradesh", status: "not_published", process_boilers_2025: 3057, official_count: null },
  { state_code: "AR", state: "Arunachal Pradesh", status: "not_published", process_boilers_2025: 103, official_count: null },
  { state_code: "AS", state: "Assam", status: "not_published", process_boilers_2025: 1671, official_count: null },
  { state_code: "BR", state: "Bihar", status: "not_published", process_boilers_2025: 621, official_count: null },
  { state_code: "CG", state: "Chhattisgarh", status: "unit_register", process_boilers_2025: 1245, official_count: null },
  { state_code: "DN", state: "Dadra and Nagar Haveli and Daman and Diu", status: "not_published", process_boilers_2025: 155, official_count: null },
  { state_code: "DL", state: "Delhi", status: "unit_register", process_boilers_2025: 123, official_count: null },
  { state_code: "GA", state: "Goa", status: "not_published", process_boilers_2025: 170, official_count: null },
  { state_code: "GJ", state: "Gujarat", status: "not_published", process_boilers_2025: 7891, official_count: 8180 },
  { state_code: "HR", state: "Haryana", status: "not_published", process_boilers_2025: 2371, official_count: null },
  { state_code: "HP", state: "Himachal Pradesh", status: "not_published", process_boilers_2025: 189, official_count: null },
  { state_code: "JH", state: "Jharkhand", status: "not_published", process_boilers_2025: 207, official_count: null },
  { state_code: "KA", state: "Karnataka", status: "not_published", process_boilers_2025: 1956, official_count: null },
  { state_code: "KL", state: "Kerala", status: "unit_register", process_boilers_2025: 1732, official_count: null },
  { state_code: "MP", state: "Madhya Pradesh", status: "not_published", process_boilers_2025: 769, official_count: null },
  { state_code: "MH", state: "Maharashtra", status: "unit_register", process_boilers_2025: 5049, official_count: 5106 },
  { state_code: "MN", state: "Manipur", status: "not_published", process_boilers_2025: 5, official_count: null },
  { state_code: "ML", state: "Meghalaya", status: "not_published", process_boilers_2025: 25, official_count: null },
  { state_code: "MZ", state: "Mizoram", status: "not_published", process_boilers_2025: 1, official_count: null },
  { state_code: "NL", state: "Nagaland", status: "not_published", process_boilers_2025: 13, official_count: null },
  { state_code: "OD", state: "Odisha", status: "district_counts", process_boilers_2025: 2111, official_count: 2162 },
  { state_code: "PB", state: "Punjab", status: "not_published", process_boilers_2025: 2026, official_count: null },
  { state_code: "PY", state: "Puducherry", status: "not_published", process_boilers_2025: 59, official_count: null },
  { state_code: "RJ", state: "Rajasthan", status: "unit_register", process_boilers_2025: 1880, official_count: null },
  { state_code: "TN", state: "Tamil Nadu", status: "not_published", process_boilers_2025: 3958, official_count: null },
  { state_code: "TS", state: "Telangana", status: "not_published", process_boilers_2025: 838, official_count: null },
  { state_code: "TR", state: "Tripura", status: "not_published", process_boilers_2025: 26, official_count: null },
  { state_code: "UP", state: "Uttar Pradesh", status: "not_published", process_boilers_2025: 2798, official_count: null },
  { state_code: "UK", state: "Uttarakhand", status: "not_published", process_boilers_2025: 1572, official_count: null },
  { state_code: "WB", state: "West Bengal", status: "not_published", process_boilers_2025: 2426, official_count: 12245 },
  { state_code: "AN", state: "Andaman and Nicobar Islands", status: "not_published", process_boilers_2025: 1, official_count: null },
  { state_code: "CH", state: "Chandigarh", status: "not_published", process_boilers_2025: 5, official_count: null },
  { state_code: "JK", state: "Jammu and Kashmir", status: "not_published", process_boilers_2025: 141, official_count: null },
  { state_code: "LA", state: "Ladakh", status: "not_published", process_boilers_2025: 1, official_count: null },
  { state_code: "SK", state: "Sikkim", status: "not_published", process_boilers_2025: 31, official_count: null },
];

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function writeJson(file, data) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(data));
  console.log("wrote", path.relative(root, file), `(${(fs.statSync(file).size / 1024).toFixed(1)} KB)`);
}

function normState(codeOrName) {
  if (!codeOrName) return "";
  const s = String(codeOrName).trim();
  if (STATE_CODES[s.toUpperCase()]) return STATE_CODES[s.toUpperCase()];
  return s
    .replace(/\s+/g, " ")
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ")
    .replace(/\bAnd\b/g, "And");
}

function num(v) {
  if (v == null || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}


function loadBiomass() {
  const dataset = JSON.parse(
    fs.readFileSync(path.join(raw, "biomass-intelligence", "dataset.json"), "utf8")
  );
  const talukas = JSON.parse(
    fs.readFileSync(path.join(raw, "biomass-intelligence", "talukas.json"), "utf8")
  );
  const sugarMills = JSON.parse(
    fs.readFileSync(path.join(raw, "biomass-intelligence", "sugar_mills.json"), "utf8")
  );
  const statesGeo = JSON.parse(
    fs.readFileSync(path.join(raw, "biomass-intelligence", "india-states.geojson"), "utf8")
  );
  return { dataset, talukas, sugarMills, statesGeo };
}

function districtIndex(dataset) {
  /** @type {Map<string, {id:string,state:string,district:string,lat:number,lon:number,totalSurplusKtpa:number}>} */
  const byKey = new Map();
  const byStateDistrict = new Map();
  for (const d of dataset.districts) {
    byKey.set(d.id, d);
    const key = `${d.state.toLowerCase()}|${d.district.toLowerCase()}`;
    byStateDistrict.set(key, d);
    // also short keys without "and"
    byStateDistrict.set(
      `${d.state.toLowerCase().replace(/\band\b/g, "").replace(/\s+/g, " ").trim()}|${d.district.toLowerCase()}`,
      d
    );
  }
  return { byKey, byStateDistrict };
}

function findDistrict(index, state, district) {
  if (!district) return null;
  const st = normState(state);
  const dist = String(district).trim();
  const tries = [
    `${st.toLowerCase()}|${dist.toLowerCase()}`,
    `${st.toLowerCase().replace(/\band\b/g, "").replace(/\s+/g, " ").trim()}|${dist.toLowerCase()}`,
  ];
  for (const t of tries) {
    if (index.byStateDistrict.has(t)) return index.byStateDistrict.get(t);
  }
  // fuzzy: district name contains / contained
  const distL = dist.toLowerCase();
  for (const [k, d] of index.byStateDistrict) {
    if (!k.startsWith(st.toLowerCase().slice(0, 4))) continue;
    if (d.district.toLowerCase() === distL) return d;
    if (d.district.toLowerCase().includes(distL) || distL.includes(d.district.toLowerCase())) {
      return d;
    }
  }
  // state-only centroid fallback: average of districts
  return null;
}

function stateCentroid(dataset, stateName) {
  const st = normState(stateName).toLowerCase();
  const rows = dataset.districts.filter((d) => d.state.toLowerCase() === st);
  if (!rows.length) return null;
  const lat = rows.reduce((s, d) => s + d.lat, 0) / rows.length;
  const lon = rows.reduce((s, d) => s + d.lon, 0) / rows.length;
  return { lat, lon };
}

function buildDemand(dataset, index) {
  const file = path.join(raw, "uploads", "Master Pipeline v3 (1).xlsx");
  const wb = XLSX.readFile(file);
  const sheet = wb.Sheets["Master Pipeline"];
  const table = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true });
  const plants = [];
  let placed = 0;
  let unplaced = 0;

  for (let i = 2; i < table.length; i++) {
    const row = table[i];
    if (!row || row[0] == null || row[1] == null) continue;
    const sector = String(row[1] || "").trim();
    const company = String(row[2] || "").trim();
    if (!company || company === "Company Name") continue;

    const stateCode = String(row[4] || "").trim();
    const districtName = String(row[5] || "").trim();
    const place = String(row[6] || "").trim();
    const plantType = String(row[7] || "").trim();
    const state = normState(stateCode);
    const match = findDistrict(index, state, districtName);
    let lat = match?.lat ?? null;
    let lon = match?.lon ?? null;
    let locatedAt = match ? "district" : "none";
    if (!match) {
      const c = stateCentroid(dataset, state);
      if (c) {
        lat = c.lat;
        lon = c.lon;
        locatedAt = "state";
      }
    }
    if (locatedAt === "none") unplaced += 1;
    else placed += 1;

    const isPower = /power|tpp|cpp|thermal/i.test(sector) || /tpp|cpp|thermal/i.test(plantType);
    plants.push({
      id: `mp-${row[0]}`,
      sr: num(row[0]),
      sector,
      company,
      customerType: String(row[3] || "").trim(),
      state,
      stateCode: stateCode.toUpperCase(),
      district: districtName,
      place,
      plantType,
      capacityUom: String(row[8] || "").trim(),
      capacity: num(row[9]),
      fossilFuel: String(row[11] || "").trim(),
      consumptionTpd: num(row[15]),
      consumptionKtpa: num(row[16]),
      biomassReqKtpa: num(row[26]),
      samarthKtpa: num(row[18]),
      remarks: String(row[27] || "").trim(),
      primaryDriver: String(row[28] || "").trim(),
      layer: isPower ? "power_plants" : "factories",
      lat,
      lon,
      locatedAt,
      districtId: match?.id ?? null,
      districtSurplusKtpa: match?.totalSurplusKtpa ?? null,
    });
  }

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    source: "Master Pipeline v3 (Project upload)",
    notes: [
      "Demand / offtake entities (power plants + industrial boilers/factories).",
      "Coordinates approximated to district HQ from biomass dataset when plant lat/lon absent.",
    ],
    totals: { plants: plants.length, placed, unplaced },
    plants,
  };
}

function parseCapacityTpd(rawCap) {
  if (!rawCap) return null;
  const m = String(rawCap).match(/([\d.]+)\s*TPD/i);
  return m ? Number(m[1]) : null;
}

function buildCompetitors(dataset, index) {
  const file = path.join(
    raw,
    "uploads",
    "biomass_pellet_briquette_competitors_mh_tn_up_mp.csv"
  );
  const text = fs.readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/).filter(Boolean);
  const header = lines[0].split(",");
  // Proper CSV parse via xlsx
  const wb = XLSX.readFile(file, { type: "file", raw: false });
  const sheetName = wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });

  const competitors = [];
  let withNativeCoords = 0;
  let placedDistrict = 0;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const state = normState(r.state);
    const district = String(r.district || "").trim();
    let lat = num(r.latitude) || null;
    let lon = num(r.longitude) || null;
    let locatedAt = "none";
    if (lat && lon && !(lat === 0 && lon === 0)) {
      locatedAt = "native";
      withNativeCoords += 1;
    } else {
      lat = null;
      lon = null;
      const match = findDistrict(index, state, district || String(r.place || r.address || "").split(",")[0]);
      if (match) {
        lat = match.lat;
        lon = match.lon;
        locatedAt = "district";
        placedDistrict += 1;
      } else {
        const c = stateCentroid(dataset, state);
        if (c) {
          lat = c.lat + ((i % 17) - 8) * 0.08;
          lon = c.lon + ((i % 13) - 6) * 0.08;
          locatedAt = "state_jitter";
        }
      }
    }

    competitors.push({
      id: `comp-${i + 1}`,
      name: String(r.name || "").trim(),
      products: String(r.products || "").trim(),
      role: String(r.role || "").trim(),
      state,
      district,
      place: String(r.place || "").trim(),
      address: String(r.address || "").trim(),
      phone: String(r.phone || "").trim(),
      email: String(r.email || "").trim(),
      website: String(r.website || "").trim(),
      capacityAsPublished: String(r.capacity_as_published || "").trim(),
      capacityTpd: parseCapacityTpd(r.capacity_as_published),
      priceAsListed: String(r.price_as_listed || "").trim(),
      gcvAsListed: String(r.gcv_as_listed || "").trim(),
      rawMaterial: String(r.raw_material || "").trim(),
      sources: String(r.sources || "").trim(),
      note: String(r.note || "").trim(),
      lat,
      lon,
      locatedAt,
    });
  }

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    source: "biomass_pellet_briquette_competitors_mh_tn_up_mp.csv",
    notes: [
      "Pellet/briquette manufacturers & suppliers for MH, TN, UP, MP.",
      "Most rows lack native coords; placed at district HQ or state centroid with light jitter.",
    ],
    totals: {
      competitors: competitors.length,
      withNativeCoords,
      placedDistrict,
    },
    competitors,
  };
}

function buildBoilers() {
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    source:
      "Cienergy/Biomass-availability-tool data_pipelines/boilers/catalog.py (iFOREST process-boiler stock + inspectorate coverage)",
    notes: [
      "Unit-level boilers.csv is NOT committed in Biomass-availability-tool; it is produced by running the boilers_pipeline (KL/MH/CG/RJ/DL + CEA).",
      "This scaffold ships the state catalog + process_boilers_2025 estimates as a demand proxy until the unit register is generated and copied in.",
      "Industrial demand sites from Master Pipeline are the primary map layer for factories/power plants.",
    ],
    catalog: BOILER_CATALOG,
    unitRows: [],
  };
}

async function main() {
  ensureDir(outDir);
  const { dataset, talukas, sugarMills, statesGeo } = loadBiomass();
  const index = districtIndex(dataset);

  // Pass-through biomass layers
  writeJson(path.join(outDir, "biomass.json"), dataset);
  writeJson(path.join(outDir, "talukas.json"), talukas);
  writeJson(path.join(outDir, "sugar_mills.json"), sugarMills);
  writeJson(path.join(outDir, "india-states.geojson"), statesGeo);

  const demand = buildDemand(dataset, index);
  writeJson(path.join(outDir, "demand.json"), demand);

  const competitors = buildCompetitors(dataset, index);
  writeJson(path.join(outDir, "competitors.json"), competitors);

  const boilers = buildBoilers();
  writeJson(path.join(outDir, "boilers.json"), boilers);

  const { buildBoundariesMain } = await import("./build-boundaries.mjs");
  const boundaries = buildBoundariesMain();

  const meta = {
    version: 1,
    generatedAt: new Date().toISOString(),
    layers: {
      biomass: { districts: dataset.districts.length, states: dataset.states.length },
      talukas: talukas.totals,
      sugarMills: sugarMills.totals,
      demand: demand.totals,
      competitors: competitors.totals,
      boilers: { catalogStates: boilers.catalog.length, unitRows: boilers.unitRows.length },
      adminBoundaries: boundaries?.totals ?? null,
    },
  };
  writeJson(path.join(outDir, "meta.json"), meta);
  console.log("done", meta.layers);
}

main();
