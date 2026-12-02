export type BiomassDistrict = {
  id: string;
  state: string;
  district: string;
  lat: number;
  lon: number;
  feedstocks: Record<string, number>;
  totalSurplusKtpa: number;
  /** Set when this row is one taluka of a district. */
  taluka?: string;
  /** Dataset district this taluka belongs to. */
  parentId?: string;
};

export type Taluka = {
  id: string;
  state: string;
  districtId: string;
  district: string;
  taluka: string;
  lat: number;
  lon: number;
  /** Share (0–1) of the district total assigned to this taluka. */
  weight: number;
  workbookKtpa: number;
  match: string;
};

export type TalukaData = {
  version: number;
  generatedAt: string;
  source: string;
  notes: string[];
  totals: { talukas: number; districts: number; unplaced: number };
  byState: Record<string, number>;
  matches: Record<string, number>;
  talukas: Taluka[];
};

export type BiomassDataset = {
  version: number;
  generatedAt: string;
  source: string;
  notes: string[];
  defaults: {
    roadFactor: number;
    radiiKm: number[];
    plantDaysPa: number;
    earthRadiusKm: number;
    collectionEfficiency: number;
    competingUseFactor: number;
    logisticsAccessFactor: number;
  };
  feedstocks: { id: string; label: string }[];
  districts: BiomassDistrict[];
  states: string[];
};

export type DemandPlant = {
  id: string;
  sr: number;
  sector: string;
  company: string;
  customerType: string;
  state: string;
  stateCode: string;
  district: string;
  place: string;
  plantType: string;
  capacityUom: string;
  capacity: number;
  fossilFuel: string;
  consumptionTpd: number;
  consumptionKtpa: number;
  biomassReqKtpa: number;
  samarthKtpa: number;
  remarks: string;
  primaryDriver: string;
  layer: "power_plants" | "factories";
  lat: number | null;
  lon: number | null;
  locatedAt: string;
  districtId: string | null;
  districtSurplusKtpa: number | null;
};

export type DemandData = {
  version: number;
  generatedAt: string;
  source: string;
  notes: string[];
  totals: { plants: number; placed: number; unplaced: number };
  plants: DemandPlant[];
};

export type Competitor = {
  id: string;
  name: string;
  products: string;
  role: string;
  state: string;
  district: string;
  place: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  capacityAsPublished: string;
  capacityTpd: number | null;
  priceAsListed: string;
  gcvAsListed: string;
  rawMaterial: string;
  sources: string;
  note: string;
  lat: number | null;
  lon: number | null;
  locatedAt: string;
};

export type CompetitorsData = {
  version: number;
  generatedAt: string;
  source: string;
  notes: string[];
  totals: { competitors: number; withNativeCoords: number; placedDistrict: number };
  competitors: Competitor[];
};

export type SugarMill = {
  id: string;
  state: string;
  factory: string;
  shortName: string;
  districtId: string;
  district: string;
  taluka: string;
  lat: number;
  lon: number;
  locatedAt: string;
  ratedTcd: number;
  caneKtpa: number;
  bagasseSurplusKtpa: number;
  pressMudKtpa: number;
  caneTrashSurplusKtpa: number;
  basis: string;
};

export type SugarMillData = {
  version: number;
  generatedAt: string;
  source: string;
  notes: string[];
  totals: { mills: number; placed: number; unplaced: number; inactive: number };
  mills: SugarMill[];
};

export type BoilerCatalogRow = {
  state_code: string;
  state: string;
  status: string;
  process_boilers_2025: number;
  official_count: number | null;
};

export type BoilersData = {
  version: number;
  generatedAt: string;
  source: string;
  notes: string[];
  catalog: BoilerCatalogRow[];
  unitRows: unknown[];
};

export type LayerKey = "power_plants" | "factories" | "competitors" | "sugar_mills" | "biomass";

export type FeasibilityPillar = {
  id: "biomass" | "demand" | "competition";
  label: string;
  score: number;
  level: "strong" | "ok" | "weak";
  headline: string;
  detail: string;
};

export type InventoryRow<T> = T & { distKm: number };

export type FeasibilityInventory = {
  districts: InventoryRow<BiomassDistrict>[];
  powerPlants: InventoryRow<DemandPlant>[];
  factories: InventoryRow<DemandPlant>[];
  competitors: InventoryRow<Competitor>[];
  sugarMills: InventoryRow<SugarMill>[];
};

export type FeasibilityResult = {
  score: number;
  verdict: "Strong" | "Watch" | "Weak";
  summary: string;
  /** Catchment = lat/lon radius screen; region = state / PAN India inventory. */
  mode: "catchment" | "region";
  origin: { lat: number; lon: number; label: string };
  radiusKm: number;
  biomassKtpa: number;
  demandKtpa: number;
  competitorCount: number;
  competitorCapacityTpd: number;
  powerCount: number;
  factoryCount: number;
  millCount: number;
  pillars: FeasibilityPillar[];
  /** Concrete entities behind each signal (sorted by distance when catchment). */
  inventory: FeasibilityInventory;
};

export type RankedSite = {
  district: BiomassDistrict;
  feasibility: FeasibilityResult;
};
