import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { LayerToggles } from "../components/LayerToggles";
import { FeasibilityMap } from "../components/FeasibilityMap";
import { InventoryDetails } from "../components/InventoryDetails";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useData } from "../lib/DataContext";
import {
  PAN_INDIA,
  assessLocation,
  assessRegion,
  suggestInState,
} from "../lib/feasibility";
import { formatFeedstockLine } from "../lib/feedstocks";
import { fmt } from "../lib/geo";
import { bandClass, bandFromScore } from "../lib/scoreBand";
import { areaLabel, hasTalukaCoverage, talukasForDistrict } from "../lib/talukas";

type Mode = "coordinates" | "place";

export function AnalyzePage() {
  const data = useData();
  const {
    biomass,
    talukas,
    units,
    demand,
    competitors,
    sugarMills,
    radiusKm,
    setRadiusKm,
    loading,
    error,
  } = data;

  const [mode, setMode] = useState<Mode>("place");
  const [lat, setLat] = useState("18.52");
  const [lon, setLon] = useState("73.85");
  const [coordsApplied, setCoordsApplied] = useState({ lat: 18.52, lon: 73.85 });

  const [region, setRegion] = useState("Maharashtra");
  const [districtId, setDistrictId] = useState("");
  const [talukaId, setTalukaId] = useState("");

  const applyCoords = () => {
    const la = Number(lat);
    const lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) return;
    if (la < -90 || la > 90 || lo < -180 || lo > 180) return;
    setCoordsApplied({ lat: la, lon: lo });
  };

  const districtsInRegion = useMemo(() => {
    if (!biomass) return [];
    if (region === PAN_INDIA) {
      return [...biomass.districts].sort((a, b) =>
        a.state === b.state
          ? a.district.localeCompare(b.district)
          : a.state.localeCompare(b.state)
      );
    }
    return biomass.districts
      .filter((d) => d.state === region)
      .slice()
      .sort((a, b) => a.district.localeCompare(b.district));
  }, [biomass, region]);

  const selectedDistrict = useMemo(
    () => districtsInRegion.find((d) => d.id === districtId) ?? null,
    [districtsInRegion, districtId]
  );

  const talukaOptions = useMemo(
    () => talukasForDistrict(talukas, districtId),
    [talukas, districtId]
  );

  const selectedTaluka = useMemo(
    () => talukaOptions.find((t) => t.id === talukaId) ?? null,
    [talukaOptions, talukaId]
  );

  const placeOrigin = useMemo(() => {
    if (mode !== "place") return null;
    if (selectedTaluka && selectedDistrict) {
      const weight = selectedTaluka.weight;
      const surplus =
        Math.round(selectedDistrict.totalSurplusKtpa * weight * 10) / 10;
      const feedstocks: Record<string, number> = {};
      for (const [k, v] of Object.entries(selectedDistrict.feedstocks)) {
        feedstocks[k] = Math.round(v * weight * 1e4) / 1e4;
      }
      return {
        lat: selectedTaluka.lat,
        lon: selectedTaluka.lon,
        label: areaLabel({
          taluka: selectedTaluka.taluka,
          district: selectedTaluka.district,
          state: selectedTaluka.state,
        }),
        kind: "taluka" as const,
        surplusKtpa: surplus,
        feedstocks,
      };
    }
    if (selectedDistrict) {
      return {
        lat: selectedDistrict.lat,
        lon: selectedDistrict.lon,
        label: `${selectedDistrict.district}, ${selectedDistrict.state}`,
        kind: "district" as const,
        surplusKtpa: selectedDistrict.totalSurplusKtpa,
        feedstocks: selectedDistrict.feedstocks,
      };
    }
    return null;
  }, [mode, selectedTaluka, selectedDistrict]);

  const catchmentOrigin = useMemo(() => {
    if (mode === "coordinates") {
      return {
        lat: coordsApplied.lat,
        lon: coordsApplied.lon,
        label: `${coordsApplied.lat.toFixed(3)}°N, ${coordsApplied.lon.toFixed(3)}°E`,
        kind: "coords" as const,
      };
    }
    if (placeOrigin) {
      return {
        lat: placeOrigin.lat,
        lon: placeOrigin.lon,
        label: placeOrigin.label,
        kind: placeOrigin.kind,
      };
    }
    return null;
  }, [mode, coordsApplied, placeOrigin]);

  const useRegionInventory = mode === "place" && !placeOrigin;

  const catchmentResult = useMemo(() => {
    if (!catchmentOrigin || !biomass || !demand || !competitors || !sugarMills) return null;
    if (useRegionInventory) return null;
    return assessLocation({
      lat: catchmentOrigin.lat,
      lon: catchmentOrigin.lon,
      label: catchmentOrigin.label,
      radiusKm,
      biomass,
      units,
      demand,
      competitors,
      sugarMills,
    });
  }, [catchmentOrigin, useRegionInventory, biomass, units, demand, competitors, sugarMills, radiusKm]);

  const regionResult = useMemo(() => {
    if (!useRegionInventory || !biomass || !demand || !competitors || !sugarMills) return null;
    return assessRegion({
      region,
      biomass,
      demand,
      competitors,
      sugarMills,
    });
  }, [useRegionInventory, region, biomass, demand, competitors, sugarMills]);

  const topSites = useMemo(() => {
    if (!biomass || !demand || !competitors || !sugarMills) return [];
    if (!useRegionInventory && !(mode === "place" && selectedDistrict && !selectedTaluka)) {
      // Still show nearby taluka ranks when a district without taluka pick is active? skip.
    }
    if (!useRegionInventory) return [];

    // Prefer taluka-level ranking where coverage exists.
    const coverStates =
      region === PAN_INDIA
        ? Object.keys(talukas?.byState ?? {})
        : hasTalukaCoverage(talukas, region)
          ? [region]
          : [];

    if (coverStates.length && units.length) {
      const scoped = units.filter((u) =>
        region === PAN_INDIA ? Boolean(u.taluka) : u.state === region && Boolean(u.taluka)
      );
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
            demand,
            competitors,
            sugarMills,
          }),
        }))
        .sort((a, b) => b.feasibility.score - a.feasibility.score)
        .slice(0, region === PAN_INDIA ? 12 : 8);
    }

    return suggestInState(
      region,
      radiusKm,
      { biomass, units, demand, competitors, sugarMills },
      region === PAN_INDIA ? 12 : 8
    ).map((row) => ({
      unit: row.district,
      feasibility: row.feasibility,
    }));
  }, [
    useRegionInventory,
    mode,
    selectedDistrict,
    selectedTaluka,
    region,
    radiusKm,
    biomass,
    demand,
    competitors,
    sugarMills,
    talukas,
    units,
  ]);

  if (loading) return <div className="state">Loading…</div>;
  if (error) return <div className="state error">{error}</div>;
  if (!biomass) return <div className="state">No biomass data.</div>;

  const result = useRegionInventory ? regionResult : catchmentResult;
  const focus = useRegionInventory ? null : catchmentOrigin;
  const mapRegion =
    mode === "place" ? selectedDistrict?.state ?? region : null;
  const talukaCoverageNote =
    region !== PAN_INDIA && !hasTalukaCoverage(talukas, region)
      ? "Taluka biomass is available for MH, TN, UP, GJ, MP only — this state uses district centres."
      : region === PAN_INDIA
        ? "Taluka biomass covers MH, TN, UP, GJ, MP; other states use districts."
        : null;

  const onRegionChange = (next: string) => {
    setRegion(next);
    setDistrictId("");
    setTalukaId("");
  };

  const onDistrictChange = (next: string) => {
    setDistrictId(next);
    setTalukaId("");
  };

  return (
    <div className="explorer">
      <section className="controls-bar">
        <div className="controls-primary">
          <div className="seg" role="group" aria-label="Location mode">
            <button
              type="button"
              className={mode === "place" ? "active" : ""}
              onClick={() => setMode("place")}
            >
              Place
            </button>
            <button
              type="button"
              className={mode === "coordinates" ? "active" : ""}
              onClick={() => setMode("coordinates")}
            >
              Coordinates
            </button>
          </div>

          {mode === "coordinates" ? (
            <>
              <label className="field">
                <span>Latitude</span>
                <input
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") applyCoords();
                  }}
                  inputMode="decimal"
                />
              </label>
              <label className="field">
                <span>Longitude</span>
                <input
                  value={lon}
                  onChange={(e) => setLon(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") applyCoords();
                  }}
                  inputMode="decimal"
                />
              </label>
              <button type="button" className="btn" onClick={applyCoords}>
                Apply
              </button>
            </>
          ) : (
            <>
              <label className="field">
                <span>State</span>
                <select value={region} onChange={(e) => onRegionChange(e.target.value)}>
                  <option value={PAN_INDIA}>{PAN_INDIA}</option>
                  {biomass.states.map((st) => (
                    <option key={st} value={st}>
                      {st}
                      {hasTalukaCoverage(talukas, st) ? " · talukas" : ""}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field field-district">
                <span>District</span>
                <select value={districtId} onChange={(e) => onDistrictChange(e.target.value)}>
                  <option value="">
                    {region === PAN_INDIA ? "— All India (inventory) —" : "— Entire state —"}
                  </option>
                  {districtsInRegion.map((d) => (
                    <option key={d.id} value={d.id}>
                      {region === PAN_INDIA ? `${d.district}, ${d.state}` : d.district}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Taluka</span>
                <select
                  value={talukaId}
                  onChange={(e) => setTalukaId(e.target.value)}
                  disabled={!districtId || talukaOptions.length === 0}
                >
                  <option value="">
                    {!districtId
                      ? "Pick a district first"
                      : talukaOptions.length === 0
                        ? "No taluka data"
                        : "— District centre —"}
                  </option>
                  {talukaOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.taluka}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <label className="field field-sm">
            <span>{useRegionInventory ? "Rank radius" : "Radius"}</span>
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
          <p className="mode-hint">
            {mode === "coordinates"
              ? "Catchment mode — scores a site within a road-adjusted radius."
              : useRegionInventory
                ? region === PAN_INDIA
                  ? "PAN India inventory — national totals plus top sites (taluka where available)."
                  : "State inventory — statewide totals plus top sites (taluka where available)."
                : placeOrigin
                  ? `${placeOrigin.kind === "taluka" ? "Taluka" : "District"} catchment — ${placeOrigin.label} · surplus ~${fmt(placeOrigin.surplusKtpa, 0)} KTPA · ${formatFeedstockLine(placeOrigin.feedstocks, biomass.feedstocks, 3, 0)}.`
                  : "Pick a district or taluka to score a catchment."}
            {talukaCoverageNote ? ` ${talukaCoverageNote}` : ""}
          </p>
        </div>
      </section>

      {result && (
        <>
          <section className="map-panel">
            <div className="map-panel-head">
              <div>
                <div className="mode-badge">
                  {result.mode === "catchment"
                    ? catchmentOrigin?.kind === "taluka"
                      ? "Taluka catchment"
                      : catchmentOrigin?.kind === "district"
                        ? "District catchment"
                        : "Catchment"
                    : "Region"}
                </div>
                <h1>{result.origin.label}</h1>
                <p>
                  {result.mode === "catchment"
                    ? `${result.radiusKm} km road catchment · ${bandFromScore(result.score)}`
                    : `${region === PAN_INDIA ? "National" : "Statewide"} inventory · ${bandFromScore(result.score)}`}
                </p>
              </div>
              <div className="kpi-inline">
                <div>
                  <span>Biomass</span>
                  <b>{fmt(result.biomassKtpa, 0)}</b>
                  <small>KTPA</small>
                </div>
                <div>
                  <span>Demand</span>
                  <b>{fmt(result.demandKtpa, 0)}</b>
                  <small>KTPA</small>
                </div>
                <div>
                  <span>Competitors</span>
                  <b>{result.competitorCount}</b>
                </div>
                <div>
                  <span>Sugar mills</span>
                  <b>{result.millCount}</b>
                </div>
              </div>
            </div>
            <ErrorBoundary>
              <FeasibilityMap
                focus={focus}
                radiusKm={!useRegionInventory ? radiusKm : undefined}
                region={mapRegion}
                highlightDistrictIds={
                  useRegionInventory
                    ? topSites.slice(0, 5).map((r) => r.unit.parentId ?? r.unit.id)
                    : selectedDistrict
                      ? [selectedDistrict.id]
                      : []
                }
                height={480}
                showLayerPanel={false}
              />
            </ErrorBoundary>
            <p className="verdict-line">
              <strong className={`verdict ${bandClass(bandFromScore(result.score))}`}>
                {bandFromScore(result.score)}
              </strong>{" "}
              {result.summary}
            </p>
          </section>

          <section className="pillars">
            {result.pillars.map((p) => {
              const band = bandFromScore(p.score);
              return (
                <article key={p.id} className={`pillar ${bandClass(band)}`}>
                  <header>
                    <h3>{p.label}</h3>
                    <b className={bandClass(band)}>{band}</b>
                  </header>
                  <p className="headline">{p.headline}</p>
                  <p className="detail">{p.detail}</p>
                </article>
              );
            })}
          </section>

          <InventoryDetails result={result} />

          {useRegionInventory && topSites.length > 0 && (
            <section className="panel">
              <header className="panel-head">
                <h2>
                  Top {topSites.some((s) => s.unit.taluka) ? "talukas" : "districts"}{" "}
                  {region === PAN_INDIA ? "nationally" : `in ${region}`}
                </h2>
                <p>
                  Ranked by {radiusKm} km catchment (High / Med / Low) ·{" "}
                  <Link to="/suggest">Open Suggest</Link>
                </p>
              </header>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>{topSites.some((s) => s.unit.taluka) ? "Taluka" : "District"}</th>
                      <th>District</th>
                      <th>State</th>
                      <th>Rating</th>
                      <th>Biomass</th>
                      <th>Crops / residues</th>
                      <th>Demand</th>
                      <th>Competitors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topSites.map((row, i) => {
                      const band = bandFromScore(row.feasibility.score);
                      const crops = formatFeedstockLine(
                        row.unit.feedstocks,
                        biomass.feedstocks,
                        3,
                        0
                      );
                      return (
                        <tr
                          key={row.unit.id}
                          className="clickable"
                          onClick={() => {
                            setRegion(row.unit.state);
                            setDistrictId(row.unit.parentId ?? row.unit.id);
                            setTalukaId(row.unit.taluka ? row.unit.id : "");
                          }}
                        >
                          <td>{i + 1}</td>
                          <td>{row.unit.taluka || row.unit.district}</td>
                          <td>{row.unit.taluka ? row.unit.district : "—"}</td>
                          <td>{row.unit.state}</td>
                          <td>
                            <strong className={`verdict ${bandClass(band)}`}>{band}</strong>
                          </td>
                          <td>{fmt(row.feasibility.biomassKtpa, 0)}</td>
                          <td className="crops-cell" title={formatFeedstockLine(row.unit.feedstocks, biomass.feedstocks, 8)}>
                            {crops}
                          </td>
                          <td>{fmt(row.feasibility.demandKtpa, 0)}</td>
                          <td>{row.feasibility.competitorCount}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
