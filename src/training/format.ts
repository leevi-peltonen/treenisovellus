import { unitLabel } from "./meta";
import type { LoggedSet } from "./progression";

export const fmtNum = (n: number, digits = 1) =>
  (Math.round(n * 10 ** digits) / 10 ** digits).toLocaleString("fi-FI", { maximumFractionDigits: digits });

export const fmtKg = (n: number | null | undefined) => (n ? `${fmtNum(n)} kg` : "–");

export const fmtRange = (slug: string, min: number, max: number) =>
  `${min === max ? min : `${min}–${max}`} ${unitLabel(slug) === "s" ? "s" : "toistoa"}`;

export const fmtRest = (sec: number) => (sec >= 60 && sec % 60 === 0 ? `${sec / 60} min` : sec > 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec} s`);

export const fmtDuration = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};

export const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, sec % 60)).padStart(2, "0")}`;

/** Esim. "60 kg × 10, 10, 9" tai "12, 11, 10" */
export function fmtSets(slug: string, sets: LoggedSet[]): string {
  if (sets.length === 0) return "–";
  const unit = unitLabel(slug) === "s" ? " s" : "";
  const weights = [...new Set(sets.map((s) => s.weightKg ?? 0))];
  if (weights.length === 1) {
    const reps = sets.map((s) => `${s.reps}${unit}`).join(", ");
    return weights[0] ? `${fmtNum(weights[0])} kg × ${reps}` : reps;
  }
  return sets.map((s) => (s.weightKg ? `${fmtNum(s.weightKg)}×${s.reps}` : `${s.reps}${unit}`)).join(", ");
}

export const fmtVolume = (kg: number) => (kg >= 1000 ? `${fmtNum(kg / 1000)} t` : `${fmtNum(kg, 0)} kg`);
