import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AdminBoundaries } from "./boundaries";
import type {
  BiomassDataset,
  BoilersData,
  CompetitorsData,
  DemandData,
  LayerKey,
  SugarMillData,
  TalukaData,
} from "./types";
import { expandToTalukas } from "./talukas";

export type AppData = {
  biomass: BiomassDataset | null;
  /** Districts expanded to talukas where workbook coverage exists. */
  units: ReturnType<typeof expandToTalukas>;
  talukas: TalukaData | null;
  /** GADM L3-matched polygons for catchment biomass distances. */
  boundaries: AdminBoundaries | null;
  demand: DemandData | null;
  competitors: CompetitorsData | null;
  sugarMills: SugarMillData | null;
  boilers: BoilersData | null;
  loading: boolean;
  error: string | null;
  layers: Record<LayerKey, boolean>;
  setLayer: (key: LayerKey, on: boolean) => void;
  radiusKm: number;
  setRadiusKm: (n: number) => void;
  selectedState: string;
  setSelectedState: (s: string) => void;
};

const defaultLayers: Record<LayerKey, boolean> = {
  power_plants: true,
  factories: true,
  competitors: true,
  sugar_mills: true,
  biomass: true,
};

const Ctx = createContext<AppData | null>(null);

async function loadJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url} (${res.status})`);
  return res.json() as Promise<T>;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [biomass, setBiomass] = useState<BiomassDataset | null>(null);
  const [talukas, setTalukas] = useState<TalukaData | null>(null);
  const [boundaries, setBoundaries] = useState<AdminBoundaries | null>(null);
  const [demand, setDemand] = useState<DemandData | null>(null);
  const [competitors, setCompetitors] = useState<CompetitorsData | null>(null);
  const [sugarMills, setSugarMills] = useState<SugarMillData | null>(null);
  const [boilers, setBoilers] = useState<BoilersData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [layers, setLayers] = useState(defaultLayers);
  const [radiusKm, setRadiusKm] = useState(75);
  const [selectedState, setSelectedState] = useState("Maharashtra");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const base = `${import.meta.env.BASE_URL}data`;
        const soft = <T,>(p: Promise<T>, onOk: (v: T) => void) =>
          p
            .then((v) => {
              if (!cancelled) onOk(v);
              return v;
            })
            .catch(() => null);

        const extras = Promise.all([
          soft(loadJson<TalukaData>(`${base}/talukas.json`), setTalukas),
          soft(loadJson<AdminBoundaries>(`${base}/admin-boundaries.json`), setBoundaries),
        ]);

        const [b, d, c, s, bo] = await Promise.all([
          loadJson<BiomassDataset>(`${base}/biomass.json`),
          loadJson<DemandData>(`${base}/demand.json`),
          loadJson<CompetitorsData>(`${base}/competitors.json`),
          loadJson<SugarMillData>(`${base}/sugar_mills.json`),
          loadJson<BoilersData>(`${base}/boilers.json`),
        ]);
        await extras;
        if (cancelled) return;
        setBiomass(b);
        setDemand(d);
        setCompetitors(c);
        setSugarMills(s);
        setBoilers(bo);
        setLoading(false);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const units = useMemo(
    () => (biomass ? expandToTalukas(biomass.districts, talukas) : []),
    [biomass, talukas]
  );

  const value = useMemo<AppData>(
    () => ({
      biomass,
      units,
      talukas,
      boundaries,
      demand,
      competitors,
      sugarMills,
      boilers,
      loading,
      error,
      layers,
      setLayer: (key, on) => setLayers((prev) => ({ ...prev, [key]: on })),
      radiusKm,
      setRadiusKm,
      selectedState,
      setSelectedState,
    }),
    [
      biomass,
      units,
      talukas,
      boundaries,
      demand,
      competitors,
      sugarMills,
      boilers,
      loading,
      error,
      layers,
      radiusKm,
      selectedState,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useData outside DataProvider");
  return ctx;
}
