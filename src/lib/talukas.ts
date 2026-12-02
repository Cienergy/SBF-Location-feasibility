import type { BiomassDistrict, Taluka, TalukaData } from "./types";

/**
 * Replace a district with its talukas wherever taluka data exists.
 * District totals and feedstock mix stay the same; only geography gets finer.
 */
export function expandToTalukas(
  districts: BiomassDistrict[],
  data: TalukaData | null
): BiomassDistrict[] {
  if (!data) return districts;

  const byDistrict = new Map<string, Taluka[]>();
  for (const t of data.talukas) {
    const list = byDistrict.get(t.districtId);
    if (list) list.push(t);
    else byDistrict.set(t.districtId, [t]);
  }

  const out: BiomassDistrict[] = [];
  for (const d of districts) {
    const talukas = byDistrict.get(d.id);
    if (!talukas?.length) {
      out.push(d);
      continue;
    }
    for (const t of talukas) {
      const feedstocks: Record<string, number> = {};
      for (const [k, v] of Object.entries(d.feedstocks)) {
        feedstocks[k] = Math.round(v * t.weight * 1e4) / 1e4;
      }
      out.push({
        id: t.id,
        state: d.state,
        district: d.district,
        taluka: t.taluka,
        parentId: d.id,
        lat: t.lat,
        lon: t.lon,
        feedstocks,
        totalSurplusKtpa: Math.round(d.totalSurplusKtpa * t.weight * 1e4) / 1e4,
      });
    }
  }
  return out;
}

export function areaLabel(d: { taluka?: string; district: string; state?: string }) {
  const base = d.taluka ? `${d.taluka}, ${d.district}` : d.district;
  return d.state ? `${base}, ${d.state}` : base;
}

export function talukasForDistrict(
  data: TalukaData | null,
  districtId: string
): Taluka[] {
  if (!data || !districtId) return [];
  return data.talukas
    .filter((t) => t.districtId === districtId)
    .slice()
    .sort((a, b) => a.taluka.localeCompare(b.taluka));
}

export function hasTalukaCoverage(data: TalukaData | null, state: string): boolean {
  if (!data) return false;
  return (data.byState[state] ?? 0) > 0;
}
