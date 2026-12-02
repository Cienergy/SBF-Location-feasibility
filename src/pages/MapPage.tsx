import { LayerToggles } from "../components/LayerToggles";
import { FeasibilityMap } from "../components/FeasibilityMap";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useData } from "../lib/DataContext";
import { PAN_INDIA } from "../lib/feasibility";
import { fmt } from "../lib/geo";

export function MapPage() {
  const {
    loading,
    error,
    biomass,
    demand,
    competitors,
    sugarMills,
    boilers,
    selectedState,
    setSelectedState,
  } = useData();

  if (loading) return <div className="state">Loading feasibility layers…</div>;
  if (error) return <div className="state error">{error}</div>;
  if (!biomass || !demand || !competitors || !sugarMills) {
    return <div className="state">Datasets missing — run npm run data.</div>;
  }

  const region = selectedState || PAN_INDIA;

  return (
    <div className="explorer">
      <section className="controls-bar">
        <div className="controls-primary">
          <div>
            <h1 className="page-title">PAN-India map</h1>
            <p className="page-sub">
              Voyager basemap framed on India. Pick a state for crop / residue popups on the surplus
              heat — use Analyze for catchment or state scoring.
            </p>
          </div>
          <label className="field field-district">
            <span>State / region</span>
            <select value={region} onChange={(e) => setSelectedState(e.target.value)}>
              <option value={PAN_INDIA}>{PAN_INDIA}</option>
              {biomass.states.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="controls-secondary">
          <LayerToggles />
        </div>
      </section>

      <section className="map-panel">
        <div className="map-panel-head">
          <div>
            <h2>Overlay inventory</h2>
            <p>
              {fmt(demand.totals.plants, 0)} demand sites · {fmt(competitors.totals.competitors, 0)}{" "}
              competitors · {fmt(sugarMills.totals.mills, 0)} sugar mills ·{" "}
              {fmt(biomass.districts.length, 0)} biomass districts
              {region !== PAN_INDIA ? ` · click surplus points for crop mix in ${region}` : ""}
            </p>
          </div>
          <div className="kpi-inline">
            <div>
              <span>Power / factories</span>
              <b>
                {demand.plants.filter((p) => p.layer === "power_plants").length}/
                {demand.plants.filter((p) => p.layer === "factories").length}
              </b>
            </div>
            <div>
              <span>Boiler catalog</span>
              <b>{boilers?.catalog.length ?? 0}</b>
              <small>states</small>
            </div>
          </div>
        </div>
        <ErrorBoundary fallback={<div className="state error">Map failed to load.</div>}>
          <FeasibilityMap height={620} region={region} showLayerPanel />
        </ErrorBoundary>
      </section>
    </div>
  );
}
