import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { LayerToggles } from "../components/LayerToggles";
import { FeasibilityMap } from "../components/FeasibilityMap";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useData } from "../lib/DataContext";
import { PAN_INDIA, assessLocation, suggestInState } from "../lib/feasibility";
import { formatFeedstockLine } from "../lib/feedstocks";
import { fmt } from "../lib/geo";
import { bandClass, bandFromScore } from "../lib/scoreBand";
import { areaLabel, hasTalukaCoverage } from "../lib/talukas";
import type { BiomassDistrict, FeasibilityResult } from "../lib/types";

type RankRow = { unit: BiomassDistrict; feasibility: FeasibilityResult };

export function SuggestPage() {
  const {
    biomass,
    units,
    boundaries,
    talukas,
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

  const ranked = useMemo((): RankRow[] => {
    if (!biomass || !demand || !competitors || !sugarMills) return [];
    const limit = selectedState === PAN_INDIA ? 20 : 15;
    const useTalukas =
      selectedState === PAN_INDIA
        ? Boolean(talukas?.talukas.length)
        : hasTalukaCoverage(talukas, selectedState);

    if (useTalukas && units.length) {
      const scoped = units.filter((u) => {
        if (!u.taluka) return false;
        return selectedState === PAN_INDIA ? true : u.state === selectedState;
      });
      if (scoped.length) {
        return scoped
          .map((unit) => ({
            unit,
            feasibility: assessLocation({
              lat: unit.lat,
              lon: unit.lon,
              label: areaLabel(unit),
              radiusKm,
              biomass,
              units,
              boundaries,
              demand,
              competitors,
              sugarMills,
            }),
          }))
          .sort((a, b) => b.feasibility.score - a.feasibility.score)
          .slice(0, limit);
      }
    }

    return suggestInState(
      selectedState,
      radiusKm,
      { biomass, units, boundaries, demand, competitors, sugarMills },
      limit
    ).map((row) => ({ unit: row.district, feasibility: row.feasibility }));
  }, [biomass, units, boundaries, talukas, demand, competitors, sugarMills, selectedState, radiusKm]);

  const focus = useMemo(() => {
    const row = ranked.find((r) => r.unit.id === picked) ?? ranked[0];
    if (!row) return null;
    return {
      lat: row.unit.lat,
      lon: row.unit.lon,
      label: areaLabel(row.unit),
    };
  }, [ranked, picked]);

  if (loading) return <div className="state">Loading…</div>;
  if (error) return <div className="state error">{error}</div>;
  if (!biomass) return <div className="state">No data.</div>;

  return (
    <div className="explorer">
      <section className="controls-bar">
        <div className="controls-primary">
          <label className="field field-district">
            <span>State / region</span>
            <select
              value={selectedState}
              onChange={(e) => {
                setSelectedState(e.target.value);
                setPicked(null);
              }}
            >
              <option value={PAN_INDIA}>{PAN_INDIA}</option>
              {biomass.states.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>
          <label className="field field-sm">
            <span>Radius</span>
            <select value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value) || 75)}>
              {(biomass.defaults.radiiKm.length
                ? biomass.defaults.radiiKm
                : [25, 50, 75, 100, 150]
              ).map((r) => (
                <option key={r} value={r}>
                  {r} km
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="controls-secondary">
          <LayerToggles />
        </div>
      </section>

      <div className="suggest-grid">
        <section className="panel rank-panel">
          <header className="panel-head">
            <h2>
              Best {ranked.some((r) => r.unit.taluka) ? "talukas" : "districts"}{" "}
              {selectedState === PAN_INDIA ? "nationally" : `in ${selectedState}`}
            </h2>
            <p>Ranked High / Med / Low from biomass + demand − competition</p>
          </header>
          <ol className="rank-list">
            {ranked.map((row, i) => {
              const band = bandFromScore(row.feasibility.score);
              return (
                <li key={row.unit.id}>
                  <button
                    type="button"
                    className={picked === row.unit.id || (!picked && i === 0) ? "active" : ""}
                    onClick={() => setPicked(row.unit.id)}
                  >
                    <span className="rank">#{i + 1}</span>
                    <span className="name">
                      {row.unit.taluka || row.unit.district}
                      <em>
                        <span className={`verdict ${bandClass(band)}`}>{band}</span>
                        {row.unit.taluka
                          ? ` · ${row.unit.district}`
                          : selectedState === PAN_INDIA
                            ? ` · ${row.unit.state}`
                            : ""}
                      </em>
                    </span>
                    <span className="meta">
                      bio {fmt(row.feasibility.biomassKtpa, 0)} ·{" "}
                      {formatFeedstockLine(row.unit.feedstocks, biomass.feedstocks, 2, 0)} · dem{" "}
                      {fmt(row.feasibility.demandKtpa, 0)} · comp {row.feasibility.competitorCount}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="map-panel">
          <div className="map-panel-head">
            <div>
              <h1>{focus?.label ?? selectedState}</h1>
              <p>
                Top site catchment at {radiusKm} km.{" "}
                {focus && <Link to="/analyze">Open in Analyze</Link>}
              </p>
            </div>
          </div>
          <ErrorBoundary>
            <FeasibilityMap
              focus={focus}
              radiusKm={radiusKm}
              region={selectedState === PAN_INDIA ? "PAN India" : selectedState}
              height={520}
              highlightDistrictIds={ranked
                .slice(0, 5)
                .map((r) => r.unit.parentId ?? r.unit.id)}
              showLayerPanel={false}
            />
          </ErrorBoundary>
        </section>
      </div>
    </div>
  );
}
