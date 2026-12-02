import { roadDistanceKm } from "./geo";
import type {
  BiomassDataset,
  CompetitorsData,
  DemandData,
  FeasibilityPillar,
  FeasibilityResult,
  RankedSite,
  SugarMillData,
} from "./types";

export type AssessInput = {
  lat: number;
  lon: number;
  label: string;
  radiusKm: number;
  roadFactor?: number;
  biomass: BiomassDataset;
  demand: DemandData;
  competitors: CompetitorsData;
  sugarMills: SugarMillData;
};

function levelFrom(score: number): FeasibilityPillar["level"] {
  if (score >= 75) return "strong";
  if (score >= 45) return "ok";
  return "weak";
}

/** First-pass heuristic: biomass surplus + demand offtake − competition pressure. */
export function assessLocation(input: AssessInput): FeasibilityResult {
  const roadFactor = input.roadFactor ?? input.biomass.defaults.roadFactor ?? 1.3;
  const origin = { lat: input.lat, lon: input.lon };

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

  const districts = inRadius(input.biomass.districts);
  const biomassKtpa = districts.reduce((s, d) => s + (d.totalSurplusKtpa || 0), 0);

  const plants = inRadius(input.demand.plants);
  const power = plants.filter((p) => p.layer === "power_plants");
  const factories = plants.filter((p) => p.layer === "factories");
  const demandKtpa = plants.reduce((s, p) => s + (p.biomassReqKtpa || 0), 0);

  const comps = inRadius(input.competitors.competitors);
  const competitorCapacityTpd = comps.reduce((s, c) => s + (c.capacityTpd || 0), 0);

  const mills = inRadius(input.sugarMills.mills);

  // Biomass pillar — surplus available in catchment
  let bioPts = 0;
  if (biomassKtpa >= 800) bioPts = 92;
  else if (biomassKtpa >= 400) bioPts = 78;
  else if (biomassKtpa >= 150) bioPts = 62;
  else if (biomassKtpa >= 50) bioPts = 45;
  else if (biomassKtpa > 0) bioPts = 28;
  if (mills.length >= 3) bioPts = Math.min(100, bioPts + 8);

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
    detail: `${biomassKtpa.toFixed(0)} KTPA district surplus · ${mills.length} sugar mills`,
  };

  // Demand pillar — offtake from power + factories
  let demPts = 0;
  if (demandKtpa >= 400) demPts = 90;
  else if (demandKtpa >= 150) demPts = 75;
  else if (demandKtpa >= 50) demPts = 58;
  else if (demandKtpa >= 10) demPts = 42;
  else if (plants.length > 0) demPts = 28;
  if (power.length >= 1) demPts = Math.min(100, demPts + 8);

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
    detail: `${demandKtpa.toFixed(0)} KTPA biomass req · ${power.length} power · ${factories.length} factories`,
  };

  // Competition — fewer pellet/briq plants is better for greenfield
  let compPts = 0;
  if (comps.length === 0) compPts = 88;
  else if (comps.length <= 2) compPts = 70;
  else if (comps.length <= 5) compPts = 52;
  else if (comps.length <= 10) compPts = 35;
  else compPts = 18;
  if (competitorCapacityTpd >= 500) compPts = Math.max(10, compPts - 15);
  else if (competitorCapacityTpd >= 200) compPts = Math.max(15, compPts - 8);

  const competitionPillar: FeasibilityPillar = {
    id: "competition",
    label: "Competition",
    score: compPts,
    level: levelFrom(compPts),
    headline:
      comps.length === 0
        ? "Open catchment — no mapped competitors"
        : `${comps.length} pellet/briq players nearby`,
    detail: `${comps.length} competitors · ${competitorCapacityTpd || 0} TPD published capacity`,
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
    verdict === "Strong"
      ? "Biomass, offtake and whitespace look aligned for a first-pass screen."
      : verdict === "Watch"
        ? "Mixed signals — dig into feedstock seasonality and competitor capacity."
        : "Weak on current thresholds for a greenfield pellet/briq plant.";

  return {
    score,
    verdict,
    summary,
    origin: { lat: input.lat, lon: input.lon, label: input.label },
    radiusKm: input.radiusKm,
    biomassKtpa: Math.round(biomassKtpa * 10) / 10,
    demandKtpa: Math.round(demandKtpa * 10) / 10,
    competitorCount: comps.length,
    competitorCapacityTpd,
    powerCount: power.length,
    factoryCount: factories.length,
    millCount: mills.length,
    pillars,
  };
}

export function suggestInState(
  state: string,
  radiusKm: number,
  data: {
    biomass: BiomassDataset;
    demand: DemandData;
    competitors: CompetitorsData;
    sugarMills: SugarMillData;
  },
  limit = 15
): RankedSite[] {
  const want = state.toLowerCase();
  const districts = data.biomass.districts.filter((d) => d.state.toLowerCase() === want);
  return districts
    .map((district) => ({
      district,
      feasibility: assessLocation({
        lat: district.lat,
        lon: district.lon,
        label: `${district.district}, ${district.state}`,
        radiusKm,
        biomass: data.biomass,
        demand: data.demand,
        competitors: data.competitors,
        sugarMills: data.sugarMills,
      }),
    }))
    .sort((a, b) => b.feasibility.score - a.feasibility.score)
    .slice(0, limit);
}
