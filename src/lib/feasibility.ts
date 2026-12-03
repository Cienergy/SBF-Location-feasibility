import {
  areaDistanceKm,
  bboxMayIntersectRadius,
  type AdminBoundaries,
} from "./boundaries";
import { formatFeedstockLine, sumFeedstocks } from "./feedstocks";
import { roadDistanceKm } from "./geo";
import type {
  BiomassDataset,
  BiomassDistrict,
  CompetitorsData,
  Competitor,
  DemandData,
  DemandPlant,
  FeasibilityInventory,
  FeasibilityPillar,
  FeasibilityResult,
  RankedSite,
  SugarMill,
  SugarMillData,
} from "./types";

export const PAN_INDIA = "PAN India";

export type AssessInput = {
  lat: number;
  lon: number;
  label: string;
  radiusKm: number;
  roadFactor?: number;
  biomass: BiomassDataset;
  /** Taluka-expanded rows when available; used for catchment inventory + surplus. */
  units?: BiomassDistrict[];
  /** GADM L3-matched admin polygons for accurate biomass catchment distances. */
  boundaries?: AdminBoundaries | null;
  demand: DemandData;
  competitors: CompetitorsData;
  sugarMills: SugarMillData;
};

export type RegionAssessInput = {
  /** Specific state name, or {@link PAN_INDIA}. */
  region: string;
  biomass: BiomassDataset;
  /** Taluka-expanded rows when available (inventory listing only). */
  units?: BiomassDistrict[];
  demand: DemandData;
  competitors: CompetitorsData;
  sugarMills: SugarMillData;
};

function levelFrom(score: number): FeasibilityPillar["level"] {
  if (score >= 75) return "strong";
  if (score >= 45) return "ok";
  return "weak";
}

function byDist<T extends { distKm: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.distKm - b.distKm);
}

function emptyInventory(): FeasibilityInventory {
  return {
    districts: [],
    powerPlants: [],
    factories: [],
    competitors: [],
    sugarMills: [],
  };
}

function scoreFromInventory(args: {
  lat: number;
  lon: number;
  label: string;
  radiusKm: number;
  mode: FeasibilityResult["mode"];
  biomassKtpa: number;
  demandKtpa: number;
  competitorCount: number;
  competitorCapacityTpd: number;
  powerCount: number;
  factoryCount: number;
  millCount: number;
  plantCount: number;
  inventory: FeasibilityInventory;
}): FeasibilityResult {
  const {
    biomassKtpa,
    demandKtpa,
    competitorCount,
    competitorCapacityTpd,
    powerCount,
    factoryCount,
    millCount,
    plantCount,
  } = args;

  let bioPts = 0;
  if (biomassKtpa >= 800) bioPts = 92;
  else if (biomassKtpa >= 400) bioPts = 78;
  else if (biomassKtpa >= 150) bioPts = 62;
  else if (biomassKtpa >= 50) bioPts = 45;
  else if (biomassKtpa > 0) bioPts = 28;
  if (millCount >= 3) bioPts = Math.min(100, bioPts + 8);

  const cropMix = formatFeedstockLine(sumFeedstocks(args.inventory.districts), null, 3, 0);
  const cropDetail = cropMix !== "—" ? ` · ${cropMix}` : "";

  const biomassPillar: FeasibilityPillar = {
    id: "biomass",
    label: "Biomass supply",
    score: bioPts,
    level: levelFrom(bioPts),
    headline:
      bioPts >= 75
        ? "Strong surplus in catchment"
        : bioPts >= 45
          ? "Adequate surplus"
          : "Thin feedstock catchment",
    detail: `${biomassKtpa.toFixed(0)} KTPA surplus${cropDetail} · ${millCount} sugar mills`,
  };

  let demPts = 0;
  if (demandKtpa >= 400) demPts = 90;
  else if (demandKtpa >= 150) demPts = 75;
  else if (demandKtpa >= 50) demPts = 58;
  else if (demandKtpa >= 10) demPts = 42;
  else if (plantCount > 0) demPts = 28;
  if (powerCount >= 1) demPts = Math.min(100, demPts + 8);

  const demandPillar: FeasibilityPillar = {
    id: "demand",
    label: "Demand / offtake",
    score: demPts,
    level: levelFrom(demPts),
    headline:
      demPts >= 75
        ? "Dense industrial & power offtake"
        : demPts >= 45
          ? "Moderate offtake nearby"
          : "Sparse demand signal",
    detail: `${demandKtpa.toFixed(0)} KTPA biomass req · ${powerCount} power · ${factoryCount} factories`,
  };

  let compPts = 0;
  if (competitorCount === 0) compPts = 88;
  else if (competitorCount <= 2) compPts = 70;
  else if (competitorCount <= 5) compPts = 52;
  else if (competitorCount <= 10) compPts = 35;
  else compPts = 18;
  if (competitorCapacityTpd >= 500) compPts = Math.max(10, compPts - 15);
  else if (competitorCapacityTpd >= 200) compPts = Math.max(15, compPts - 8);

  const competitionPillar: FeasibilityPillar = {
    id: "competition",
    label: "Competition",
    score: compPts,
    level: levelFrom(compPts),
    headline:
      competitorCount === 0
        ? "Open catchment — no mapped competitors"
        : `${competitorCount} pellet/briq players nearby`,
    detail: `${competitorCount} competitors · ${competitorCapacityTpd || 0} TPD published capacity`,
  };

  const pillars = [biomassPillar, demandPillar, competitionPillar];
  const score = Math.round(bioPts * 0.4 + demPts * 0.35 + compPts * 0.25);
  const weak = pillars.filter((p) => p.level === "weak").length;
  const strong = pillars.filter((p) => p.level === "strong").length;

  let verdict: FeasibilityResult["verdict"] = "Watch";
  if (score >= 70 && weak === 0) verdict = "Strong";
  else if (score >= 60 && strong >= 2) verdict = "Strong";
  else if (score < 42 || weak >= 2) verdict = "Weak";

  const summary =
    args.mode === "region"
      ? verdict === "Strong"
        ? "Region inventory looks favourable on biomass, offtake and whitespace."
        : verdict === "Watch"
          ? "Mixed regional signals — compare top districts before shortlisting."
          : "Weak regional screen on current thresholds for greenfield siting."
      : verdict === "Strong"
        ? "Biomass, offtake and whitespace look aligned for a first-pass screen."
        : verdict === "Watch"
          ? "Mixed signals — dig into feedstock seasonality and competitor capacity."
          : "Weak on current thresholds for a greenfield pellet/briq plant.";

  return {
    score,
    verdict,
    summary,
    mode: args.mode,
    origin: { lat: args.lat, lon: args.lon, label: args.label },
    radiusKm: args.radiusKm,
    biomassKtpa: Math.round(biomassKtpa * 10) / 10,
    demandKtpa: Math.round(demandKtpa * 10) / 10,
    competitorCount,
    competitorCapacityTpd,
    powerCount,
    factoryCount,
    millCount,
    pillars,
    inventory: args.inventory,
  };
}

/** First-pass heuristic: biomass surplus + demand offtake − competition pressure. */
export function assessLocation(input: AssessInput): FeasibilityResult {
  const roadFactor = input.roadFactor ?? input.biomass.defaults.roadFactor ?? 1.3;
  const origin = { lat: input.lat, lon: input.lon };
  // Prefer taluka rows in catchment so inventory can break down by taluka + crop.
  const biomassAreas = input.units?.length ? input.units : input.biomass.districts;
  const boundaries = input.boundaries;

  const inRadius = <T extends { lat: number | null; lon: number | null }>(
    rows: T[]
  ): (T & { distKm: number })[] =>
    rows
      .filter((r): r is T & { lat: number; lon: number } => r.lat != null && r.lon != null)
      .map((r) => ({
        ...r,
        distKm: roadDistanceKm(origin, { lat: r.lat, lon: r.lon }, roadFactor),
      }))
      .filter((r) => r.distKm <= input.radiusKm);

  // Biomass uses GADM polygon distance (0 if origin is inside the taluka/district).
  const districts = byDist(
    biomassAreas
      .filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lon))
      .map((d) => {
        const poly = boundaries?.areas?.[d.id];
        if (poly && !bboxMayIntersectRadius(origin, poly.b, input.radiusKm / Math.max(roadFactor, 1))) {
          return { ...d, distKm: Number.POSITIVE_INFINITY };
        }
        return {
          ...d,
          distKm: areaDistanceKm(origin, d, boundaries, roadFactor),
        };
      })
      .filter((d) => d.distKm <= input.radiusKm)
  );
  const biomassKtpa = districts.reduce((s, d) => s + (d.totalSurplusKtpa || 0), 0);

  const plants = inRadius(input.demand.plants);
  const power = byDist(plants.filter((p) => p.layer === "power_plants"));
  const factories = byDist(plants.filter((p) => p.layer === "factories"));
  const demandKtpa = plants.reduce((s, p) => s + (p.biomassReqKtpa || 0), 0);

  const comps = byDist(inRadius(input.competitors.competitors));
  const competitorCapacityTpd = comps.reduce((s, c) => s + (c.capacityTpd || 0), 0);

  const mills = byDist(inRadius(input.sugarMills.mills));

  return scoreFromInventory({
    lat: input.lat,
    lon: input.lon,
    label: input.label,
    radiusKm: input.radiusKm,
    mode: "catchment",
    biomassKtpa,
    demandKtpa,
    competitorCount: comps.length,
    competitorCapacityTpd,
    powerCount: power.length,
    factoryCount: factories.length,
    millCount: mills.length,
    plantCount: plants.length,
    inventory: {
      districts,
      powerPlants: power,
      factories,
      competitors: comps,
      sugarMills: mills,
    },
  });
}

function inRegionState(state: string, region: string): boolean {
  if (region === PAN_INDIA) return true;
  return state.toLowerCase() === region.toLowerCase();
}

function regionCentroid(districts: BiomassDistrict[]): { lat: number; lon: number } {
  if (districts.length === 0) return { lat: 22.5, lon: 79 };
  const lat = districts.reduce((s, d) => s + d.lat, 0) / districts.length;
  const lon = districts.reduce((s, d) => s + d.lon, 0) / districts.length;
  return { lat, lon };
}

/**
 * State / PAN India inventory screen — same pillars, but filtered by region
 * membership instead of a road catchment.
 */
export function assessRegion(input: RegionAssessInput): FeasibilityResult {
  const region = input.region;
  const sourceDistricts = input.biomass.districts.filter((d) => inRegionState(d.state, region));
  // Prefer taluka rows for crop×area inventory; totals stay district-based (no double-count).
  const biomassAreas = (input.units?.length ? input.units : input.biomass.districts).filter((d) =>
    inRegionState(d.state, region)
  );
  const plants = input.demand.plants.filter((p) => inRegionState(p.state, region));
  const comps = input.competitors.competitors.filter((c) => inRegionState(c.state, region));
  const mills = input.sugarMills.mills.filter((m) => inRegionState(m.state, region));

  const biomassKtpa = sourceDistricts.reduce((s, d) => s + (d.totalSurplusKtpa || 0), 0);
  const demandKtpa = plants.reduce((s, p) => s + (p.biomassReqKtpa || 0), 0);
  const competitorCapacityTpd = comps.reduce((s, c) => s + (c.capacityTpd || 0), 0);
  const power = plants.filter((p) => p.layer === "power_plants");
  const factories = plants.filter((p) => p.layer === "factories");
  const center = regionCentroid(sourceDistricts);
  const label = region === PAN_INDIA ? "PAN India" : region;

  const withZeroDist = <T,>(rows: T[]): (T & { distKm: number })[] =>
    rows.map((r) => ({ ...r, distKm: 0 }));

  const inventory: FeasibilityInventory = {
    districts: withZeroDist(biomassAreas).sort((a, b) => b.totalSurplusKtpa - a.totalSurplusKtpa),
    powerPlants: withZeroDist(power).sort((a, b) => b.biomassReqKtpa - a.biomassReqKtpa),
    factories: withZeroDist(factories).sort((a, b) => b.biomassReqKtpa - a.biomassReqKtpa),
    competitors: withZeroDist(comps),
    sugarMills: withZeroDist(mills).sort((a, b) => b.bagasseSurplusKtpa - a.bagasseSurplusKtpa),
  };

  const result = scoreFromInventory({
    lat: center.lat,
    lon: center.lon,
    label,
    radiusKm: 0,
    mode: "region",
    biomassKtpa,
    demandKtpa,
    competitorCount: comps.length,
    competitorCapacityTpd,
    powerCount: power.length,
    factoryCount: factories.length,
    millCount: mills.length,
    plantCount: plants.length,
    inventory,
  });

  // Soften absolute competition penalty for large regions so PAN India stays readable.
  if (region === PAN_INDIA || sourceDistricts.length > 40) {
    const bio = result.pillars.find((p) => p.id === "biomass")!;
    const dem = result.pillars.find((p) => p.id === "demand")!;
    const comp = result.pillars.find((p) => p.id === "competition")!;
    const density = biomassKtpa > 0 ? competitorCapacityTpd / biomassKtpa : competitorCapacityTpd;
    let compPts = 70;
    if (comps.length === 0) compPts = 88;
    else if (density < 0.05) compPts = 72;
    else if (density < 0.15) compPts = 55;
    else if (density < 0.35) compPts = 40;
    else compPts = 25;
    comp.score = compPts;
    comp.level = levelFrom(compPts);
    comp.headline =
      comps.length === 0
        ? "No mapped competitors in region"
        : `${comps.length} competitors across the region`;
    comp.detail = `${comps.length} competitors · ${competitorCapacityTpd || 0} TPD · density ${density.toFixed(2)} TPD/KTPA surplus`;
    bio.headline =
      bio.score >= 75 ? "Strong regional surplus" : bio.score >= 45 ? "Moderate regional surplus" : "Thin regional surplus";
    dem.headline =
      dem.score >= 75 ? "Strong regional offtake" : dem.score >= 45 ? "Moderate regional offtake" : "Sparse regional offtake";

    const score = Math.round(bio.score * 0.4 + dem.score * 0.35 + comp.score * 0.25);
    const weak = [bio, dem, comp].filter((p) => p.level === "weak").length;
    const strong = [bio, dem, comp].filter((p) => p.level === "strong").length;
    let verdict: FeasibilityResult["verdict"] = "Watch";
    if (score >= 70 && weak === 0) verdict = "Strong";
    else if (score >= 60 && strong >= 2) verdict = "Strong";
    else if (score < 42 || weak >= 2) verdict = "Weak";
    result.score = score;
    result.verdict = verdict;
    result.summary =
      verdict === "Strong"
        ? "Region inventory looks favourable on biomass, offtake and whitespace."
        : verdict === "Watch"
          ? "Mixed regional signals — compare top districts before shortlisting."
          : "Weak regional screen on current thresholds for greenfield siting.";
  }

  return result;
}

export function filterRegionDistricts(
  region: string,
  biomass: BiomassDataset
): BiomassDistrict[] {
  return biomass.districts.filter((d) => inRegionState(d.state, region));
}

export function filterRegionPlants(region: string, demand: DemandData): DemandPlant[] {
  return demand.plants.filter((p) => inRegionState(p.state, region));
}

export function filterRegionCompetitors(
  region: string,
  competitors: CompetitorsData
): Competitor[] {
  return competitors.competitors.filter((c) => inRegionState(c.state, region));
}

export function filterRegionMills(region: string, sugarMills: SugarMillData): SugarMill[] {
  return sugarMills.mills.filter((m) => inRegionState(m.state, region));
}

export function suggestInState(
  state: string,
  radiusKm: number,
  data: {
    biomass: BiomassDataset;
    units?: BiomassDistrict[];
    boundaries?: AdminBoundaries | null;
    demand: DemandData;
    competitors: CompetitorsData;
    sugarMills: SugarMillData;
  },
  limit = 15
): RankedSite[] {
  const districts =
    state === PAN_INDIA
      ? data.biomass.districts
      : data.biomass.districts.filter((d) => d.state.toLowerCase() === state.toLowerCase());
  return districts
    .map((district) => ({
      district,
      feasibility: assessLocation({
        lat: district.lat,
        lon: district.lon,
        label: `${district.district}, ${district.state}`,
        radiusKm,
        biomass: data.biomass,
        units: data.units,
        boundaries: data.boundaries,
        demand: data.demand,
        competitors: data.competitors,
        sugarMills: data.sugarMills,
      }),
    }))
    .sort((a, b) => b.feasibility.score - a.feasibility.score)
    .slice(0, limit);
}

export { emptyInventory };
