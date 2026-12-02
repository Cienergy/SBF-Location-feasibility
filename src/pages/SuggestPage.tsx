import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { LayerToggles } from "../components/LayerToggles";
import { FeasibilityMap } from "../components/FeasibilityMap";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useData } from "../lib/DataContext";
import { suggestInState } from "../lib/feasibility";
import { fmt } from "../lib/geo";

export function SuggestPage() {
  const {
    biomass,
    demand,
    competitors,
    sugarMills,
    loading,
    error,
    radiusKm,
    setRadiusKm,
    selectedState,
    setSelectedState,
  } = useData();
  const [picked, setPicked] = useState<string | null>(null);

  const ranked = useMemo(() => {
    if (!biomass || !demand || !competitors || !sugarMills) return [];
    return suggestInState(selectedState, radiusKm, {
      biomass,
      demand,
      competitors,
      sugarMills,
    });
  }, [biomass, demand, competitors, sugarMills, selectedState, radiusKm]);

  const focus = useMemo(() => {
    const row = ranked.find((r) => r.district.id === picked) ?? ranked[0];
    if (!row) return null;
    return {
      lat: row.district.lat,
      lon: row.district.lon,
      label: `${row.district.district}, ${row.district.state}`,
    };
  }, [ranked, picked]);

  if (loading) return <div className="state">Loading…</div>;
  if (error) return <div className="state error">{error}</div>;
  if (!biomass) return <div className="state">No data.</div>;

  return (
    <div className="explorer">
      <section className="controls-bar">
        <div className="controls-primary">
          <label className="field">
            <span>State</span>
            <select value={selectedState} onChange={(e) => setSelectedState(e.target.value)}>
              {biomass.states.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>
          <label className="field field-sm">
            <span>Radius km</span>
            <input
              type="number"
              min={25}
              max={200}
              step={25}
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value) || 75)}
            />
          </label>
        </div>
        <div className="controls-secondary">
          <LayerToggles />
        </div>
      </section>

      <div className="suggest-grid">
        <section className="panel rank-panel">
          <header className="panel-head">
            <h2>Best districts in {selectedState}</h2>
            <p>Ranked by first-pass biomass + demand − competition score</p>
          </header>
          <ol className="rank-list">
            {ranked.map((row, i) => (
              <li key={row.district.id}>
                <button
                  type="button"
                  className={picked === row.district.id || (!picked && i === 0) ? "active" : ""}
                  onClick={() => setPicked(row.district.id)}
                >
                  <span className="rank">#{i + 1}</span>
                  <span className="name">
                    {row.district.district}
                    <em>
                      {row.feasibility.verdict} · {row.feasibility.score}
                    </em>
                  </span>
                  <span className="meta">
                    bio {fmt(row.feasibility.biomassKtpa, 0)} · dem{" "}
                    {fmt(row.feasibility.demandKtpa, 0)} · comp {row.feasibility.competitorCount}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section className="map-panel">
          <div className="map-panel-head">
            <div>
              <h1>{focus?.label ?? selectedState}</h1>
              <p>
                Top site catchment at {radiusKm} km.{" "}
                {focus && (
                  <Link to={`/analyze`}>Open in Analyze</Link>
                )}
              </p>
            </div>
          </div>
          <ErrorBoundary>
            <FeasibilityMap
              focus={focus}
              radiusKm={radiusKm}
              height={520}
              highlightDistrictIds={ranked.slice(0, 5).map((r) => r.district.id)}
            />
          </ErrorBoundary>
        </section>
      </div>
    </div>
  );
}
