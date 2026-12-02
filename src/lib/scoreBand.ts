/** Display bands for feasibility scores. Numeric scores stay for ranking only. */
export type ScoreBand = "High" | "Med" | "Low";

export function bandFromScore(score: number): ScoreBand {
  if (score >= 90) return "High";
  if (score >= 65) return "Med";
  return "Low";
}

export function bandClass(band: ScoreBand): string {
  return `band-${band.toLowerCase()}`;
}
