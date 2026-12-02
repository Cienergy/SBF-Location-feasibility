import { useMemo, useState } from "react";
import { LayerToggles } from "../components/LayerToggles";
import { FeasibilityMap } from "../components/FeasibilityMap";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useData } from "../lib/DataContext";
import { assessLocation } from "../lib/feasibility";
import { fmt, parseCoords } from "../lib/geo";

export function AnalyzePage() {
  const data = useData();
  const { biomass, demand, competitors, sugarMills, radiusKm, setRadiusKm, loading, error } = data;
  const [query, setQuery] = useState("18.52, 73.85");
  const [districtId, setDistrictId] = useState("");

  const origin = useMemo(() => {
    if (!biomass) return null;
    if (districtId) {
      const d = biomass.districts.find((x) => x.id === districtId);
      if (d) return { lat: d.lat, lon: d.lon, label: `${d.district}, ${d.state}` };
    }
    const coords = parseCoords(query);
    if (coords) return { ...coords, label: `${coords.lat.toFixed(3)}, ${coords.lon.toFixed(3)}` };
    // place search: match district name
    const q = query.trim().toLowerCase();
    const hit = biomass.districts.find(
      (d) =>
        d.district.toLowerCase() === q ||
        `${d.district}, ${d.state}`.toLowerCase() === q ||
        d.district.toLowerCase().includes(q)
    );
    if (hit) return { lat: hit.lat, lon: hit.lon, label: `${hit.district}, ${hit.state}` };
    return null;
  }, [biomass, query, districtId]);

  const result = useMemo(() => {
    if (!origin || !biomass || !demand || !competitors || !sugarMills) return null;
    return assessLocation({
      lat: origin.lat,
      lon: origin.lon,
      label: origin.label,
      radiusKm,
      biomass,
      demand,
      competitors,
      sugarMills,
    });
  }, [origin, biomass, demand, competitors, sugarMills, radiusKm]);

  if (loading) return <div className="state">Loading…</div>;
  if (error) return <div className="state error">{error}</div>;
  if (!biomass) return <div className="state">No biomass data.</div>;

  const states = biomass.states;

  return (
    <div className="explorer">
      <section className="controls-bar">
        <div className="controls-primary">
          <label className="field field-district">
            <span>Coordinates or place</span>
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setDistrictId("");
              }}
              placeholder="18.52, 73.85 or Solapur"
            />
          </label>
          <label className="field">
            <span>Or pick district</span>
            <select
              value={districtId}
              onChange={(e) => {
                setDistrictId(e.target.value);
                if (e.target.value) {
                  const d = biomass.districts.find((x) => x.id === e.target.value);
                  if (d) setQuery(`${d.district}, ${d.state}`);
                }
              }}
            >
              <option value="">—</option>
              {states.map((st) => (
                <optgroup key={st} label={st}>
                  {biomass.districts
                    .filter((d) => d.state === st)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.district}
                      </option>
                    ))}
                </optgroup>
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

      {!origin && <div className="state">Enter lat,lon or a district name.</div>}

      {result && origin && (
        <>
          <section className="map-panel">
            <div className="map-panel-head">
              <div>
                <h1>{result.origin.label}</h1>
                <p>
                  {result.radiusKm} km catchment · score {result.score}/100 · {result.verdict}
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
              </div>
            </div>
            <ErrorBoundary>
              <FeasibilityMap focus={origin} radiusKm={radiusKm} height={480} />
            </ErrorBoundary>
            <p className="verdict-line">
              <strong className={`verdict ${result.verdict.toLowerCase()}`}>{result.verdict}</strong>{" "}
              {result.summary}
            </p>
          </section>

          <section className="pillars">
            {result.pillars.map((p) => (
              <article key={p.id} className={`pillar ${p.level}`}>
                <header>
                  <h3>{p.label}</h3>
                  <b>{p.score}</b>
                </header>
                <p className="headline">{p.headline}</p>
                <p className="detail">{p.detail}</p>
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
