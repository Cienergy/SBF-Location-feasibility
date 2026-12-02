/** Crop / residue helpers for biomass district & taluka rows. */

export type FeedstockMeta = { id: string; label: string };

export type FeedstockAmount = { id: string; label: string; ktpa: number };

const FALLBACK_LABELS: Record<string, string> = {
  paddy_straw: "Paddy Straw",
  wheat_straw: "Wheat Straw",
  maize_stover: "Maize Stover",
  mustard_stalk: "Mustard Stalk",
  cane_trash: "Cane Trash",
  press_mud: "Press Mud",
  soya_trash: "Soya Trash",
  of_msw: "OF MSW",
};

export function feedstockLabel(id: string, catalog?: FeedstockMeta[] | null): string {
  const fromCatalog = catalog?.find((f) => f.id === id)?.label;
  if (fromCatalog) return fromCatalog;
  return FALLBACK_LABELS[id] ?? id.replace(/_/g, " ");
}

/** Non-zero feedstocks, largest first. */
export function listFeedstocks(
  feedstocks: Record<string, number> | null | undefined,
  catalog?: FeedstockMeta[] | null,
  limit = 8
): FeedstockAmount[] {
  if (!feedstocks) return [];
  return Object.entries(feedstocks)
    .filter(([, v]) => Number.isFinite(v) && v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id, ktpa]) => ({ id, label: feedstockLabel(id, catalog), ktpa }));
}

/** Compact text: "Paddy Straw 12.4 · Wheat Straw 3.1". */
export function formatFeedstockLine(
  feedstocks: Record<string, number> | null | undefined,
  catalog?: FeedstockMeta[] | null,
  limit = 3,
  digits = 1
): string {
  const rows = listFeedstocks(feedstocks, catalog, limit);
  if (!rows.length) return "—";
  return rows.map((r) => `${r.label} ${r.ktpa.toFixed(digits)}`).join(" · ");
}

/** Leaflet-safe HTML block for crop / residue mix. */
export function feedstockPopupHtml(
  feedstocks: Record<string, number> | null | undefined,
  catalog?: FeedstockMeta[] | null,
  escHtml: (s: string) => string = (s) => s
): string {
  const rows = listFeedstocks(feedstocks, catalog, 8);
  if (!rows.length) return `<div class="feed-pop muted">No crop surplus recorded</div>`;
  const items = rows
    .map(
      (r) =>
        `<li><span>${escHtml(r.label)}</span><b>${r.ktpa.toFixed(1)} KTPA</b></li>`
    )
    .join("");
  return `<div class="feed-pop"><div class="feed-pop-title">Crop / residue mix</div><ul>${items}</ul></div>`;
}

/** Aggregate feedstock KTPA across many district/taluka rows. */
export function sumFeedstocks(
  rows: { feedstocks?: Record<string, number> }[]
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    if (!row.feedstocks) continue;
    for (const [id, v] of Object.entries(row.feedstocks)) {
      if (!Number.isFinite(v) || v <= 0) continue;
      out[id] = (out[id] ?? 0) + v;
    }
  }
  return out;
}

export type AreaCropRow = {
  areaId: string;
  taluka?: string;
  district: string;
  state: string;
  cropId: string;
  cropLabel: string;
  ktpa: number;
  distKm: number;
  totalSurplusKtpa: number;
};

/**
 * Flatten catchment / region biomass areas into one row per (area × crop).
 * Prefer taluka rows when present; skips tiny residues under `minKtpa`.
 */
export function expandAreaCrops(
  areas: {
    id: string;
    taluka?: string;
    district: string;
    state: string;
    feedstocks?: Record<string, number>;
    totalSurplusKtpa: number;
    distKm?: number;
  }[],
  catalog?: FeedstockMeta[] | null,
  minKtpa = 0.05
): AreaCropRow[] {
  const out: AreaCropRow[] = [];
  for (const area of areas) {
    const crops = listFeedstocks(area.feedstocks, catalog, 20).filter((c) => c.ktpa >= minKtpa);
    for (const crop of crops) {
      out.push({
        areaId: area.id,
        taluka: area.taluka,
        district: area.district,
        state: area.state,
        cropId: crop.id,
        cropLabel: crop.label,
        ktpa: crop.ktpa,
        distKm: area.distKm ?? 0,
        totalSurplusKtpa: area.totalSurplusKtpa,
      });
    }
  }
  return out.sort((a, b) => a.distKm - b.distKm || b.ktpa - a.ktpa || a.cropLabel.localeCompare(b.cropLabel));
}
