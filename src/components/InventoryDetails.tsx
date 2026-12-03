import type { ReactNode } from "react";
import { useMemo } from "react";
import { useData } from "../lib/DataContext";
import { formatFeedstockLine, listFeedstocks, sumFeedstocks } from "../lib/feedstocks";
import { fmt } from "../lib/geo";
import { bandClass, bandFromScore } from "../lib/scoreBand";
import type { FeasibilityResult } from "../lib/types";

type Props = {
  result: FeasibilityResult;
};

function Section({
  title,
  count,
  bandScore,
  defaultOpen,
  children,
}: {
  title: string;
  count: number;
  bandScore?: number;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const band = bandScore != null ? bandFromScore(bandScore) : null;
  return (
    <details className="inventory-block" open={defaultOpen}>
      <summary>
        <span className="inventory-title">{title}</span>
        <span className="inventory-count">{count}</span>
        {band ? <span className={`verdict ${bandClass(band)}`}>{band}</span> : null}
      </summary>
      <div className="inventory-body">{children}</div>
    </details>
  );
}

export function InventoryDetails({ result }: Props) {
  const { biomass } = useData();
  const catalog = biomass?.feedstocks;
  const { inventory, mode, pillars, radiusKm, biomassKtpa } = result;
  const showDist = mode === "catchment";
  const hasTalukaRows = inventory.districts.some((d) => d.taluka);
  const bioBand = pillars.find((p) => p.id === "biomass")?.score;
  const demBand = pillars.find((p) => p.id === "demand")?.score;
  const compBand = pillars.find((p) => p.id === "competition")?.score;

  const cropTotals = useMemo(
    () => listFeedstocks(sumFeedstocks(inventory.districts), catalog, 12),
    [inventory.districts, catalog]
  );
  const areaLabel = hasTalukaRows ? "taluka" : "district";
  const surplusTitle =
    mode === "catchment"
      ? hasTalukaRows
        ? "Surplus available in nearby talukas"
        : "Surplus available in nearby districts"
      : hasTalukaRows
        ? "Surplus available by taluka"
        : "Surplus available by district";

  return (
    <section className="panel inventory-panel">
      <header className="panel-head">
        <h2>Entities in {mode === "catchment" ? "catchment" : "region"}</h2>
        <p>Expand each layer to see the concrete sites behind High / Med / Low</p>
      </header>

      <Section
        title="Crop biomass available"
        count={cropTotals.length}
        bandScore={bioBand}
        defaultOpen
      >
        {cropTotals.length === 0 ? (
          <p className="muted">
            {mode === "catchment"
              ? `No crop / residue surplus inside the ${radiusKm} km catchment.`
              : "No crop / residue surplus for this selection."}
          </p>
        ) : (
          <>
            <p className="inventory-note">
              Crop / residue mix for this {mode === "catchment" ? `${radiusKm} km catchment` : "selection"}
              {" · "}
              total surplus {fmt(biomassKtpa, 0)} KTPA
            </p>
            <div className="table-wrap compact">
              <table>
                <thead>
                  <tr>
                    <th>Crop / residue</th>
                    <th>Surplus KTPA</th>
                    <th>Share</th>
                  </tr>
                </thead>
                <tbody>
                  {cropTotals.map((crop) => (
                    <tr key={crop.id}>
                      <td>{crop.label}</td>
                      <td>{fmt(crop.ktpa, 1)}</td>
                      <td>
                        {biomassKtpa > 0
                          ? `${((100 * crop.ktpa) / biomassKtpa).toFixed(0)}%`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Section>

      <Section title={surplusTitle} count={inventory.districts.length} defaultOpen>
        {inventory.districts.length === 0 ? (
          <p className="muted">No {areaLabel} surplus rows in scope.</p>
        ) : (
          <>
            <p className="inventory-note">
              Per-{areaLabel} surplus and crop mix
              {mode === "catchment"
                ? ` inside ${radiusKm} km (distance to GADM taluka/district boundary)`
                : ""}
            </p>
            <div className="table-wrap compact">
              <table>
                <thead>
                  <tr>
                    {hasTalukaRows ? <th>Taluka</th> : null}
                    <th>District</th>
                    <th>State</th>
                    <th>Surplus KTPA</th>
                    <th>Crops / residues</th>
                    {showDist ? <th>Distance</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {inventory.districts.map((d) => (
                    <tr key={d.id}>
                      {hasTalukaRows ? <td>{d.taluka || "—"}</td> : null}
                      <td>{d.district}</td>
                      <td>{d.state}</td>
                      <td>{fmt(d.totalSurplusKtpa, 1)}</td>
                      <td
                        className="crops-cell"
                        title={formatFeedstockLine(d.feedstocks, catalog, 8)}
                      >
                        {formatFeedstockLine(d.feedstocks, catalog, 3)}
                      </td>
                      {showDist ? <td>{fmt(d.distKm, 1)} km</td> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Section>

      <Section title="Power plants" count={inventory.powerPlants.length} bandScore={demBand} defaultOpen>
        {inventory.powerPlants.length === 0 ? (
          <p className="muted">No power plants in scope.</p>
        ) : (
          <div className="table-wrap compact">
            <table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Plant type</th>
                  <th>Place</th>
                  <th>Biomass req</th>
                  {showDist ? <th>Distance</th> : null}
                </tr>
              </thead>
              <tbody>
                {inventory.powerPlants.map((p) => (
                  <tr key={p.id}>
                    <td>{p.company}</td>
                    <td>{p.plantType}</td>
                    <td>
                      {p.district}, {p.state}
                    </td>
                    <td>{fmt(p.biomassReqKtpa, 0)} KTPA</td>
                    {showDist ? <td>{fmt(p.distKm, 1)} km</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Factories" count={inventory.factories.length} bandScore={demBand}>
        {inventory.factories.length === 0 ? (
          <p className="muted">No factories in scope.</p>
        ) : (
          <div className="table-wrap compact">
            <table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Sector</th>
                  <th>Place</th>
                  <th>Biomass req</th>
                  {showDist ? <th>Distance</th> : null}
                </tr>
              </thead>
              <tbody>
                {inventory.factories.map((p) => (
                  <tr key={p.id}>
                    <td>{p.company}</td>
                    <td>{p.sector || p.plantType}</td>
                    <td>
                      {p.district}, {p.state}
                    </td>
                    <td>{fmt(p.biomassReqKtpa, 0)} KTPA</td>
                    {showDist ? <td>{fmt(p.distKm, 1)} km</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section
        title="Competitors"
        count={inventory.competitors.length}
        bandScore={compBand}
        defaultOpen={inventory.competitors.length > 0}
      >
        {inventory.competitors.length === 0 ? (
          <p className="muted">No mapped competitors in scope.</p>
        ) : (
          <div className="table-wrap compact">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Place</th>
                  <th>Capacity</th>
                  {showDist ? <th>Distance</th> : null}
                </tr>
              </thead>
              <tbody>
                {inventory.competitors.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>{c.role}</td>
                    <td>
                      {[c.district, c.state].filter(Boolean).join(", ")}
                    </td>
                    <td>{c.capacityAsPublished || (c.capacityTpd != null ? `${c.capacityTpd} TPD` : "—")}</td>
                    {showDist ? <td>{fmt(c.distKm, 1)} km</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Sugar mills" count={inventory.sugarMills.length} bandScore={bioBand}>
        {inventory.sugarMills.length === 0 ? (
          <p className="muted">No sugar mills in scope.</p>
        ) : (
          <div className="table-wrap compact">
            <table>
              <thead>
                <tr>
                  <th>Mill</th>
                  <th>Taluka</th>
                  <th>Place</th>
                  <th>Bagasse surplus</th>
                  {showDist ? <th>Distance</th> : null}
                </tr>
              </thead>
              <tbody>
                {inventory.sugarMills.map((m) => (
                  <tr key={m.id}>
                    <td>{m.factory}</td>
                    <td>{m.taluka || "—"}</td>
                    <td>
                      {m.district}, {m.state}
                    </td>
                    <td>{fmt(m.bagasseSurplusKtpa, 1)} KTPA</td>
                    {showDist ? <td>{fmt(m.distKm, 1)} km</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </section>
  );
}
