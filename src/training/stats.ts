/** Edistymisen laskenta: arvioitu 1RM, volyymi ja ennätykset. */
import { weekStart } from "./dates";

export interface SetRow {
  workoutId: number;
  date: string; // YYYY-MM-DD
  slug: string;
  reps: number;
  weightKg: number | null;
}

/** Epleyn kaava. */
export function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

export const setVolume = (s: { reps: number; weightKg: number | null }) => s.reps * (s.weightKg ?? 0);

export interface SessionPoint {
  date: string;
  workoutId: number;
  bestWeight: number;
  best1RM: number;
  maxReps: number;
  volume: number;
}

/** Yhden liikkeen kehitys treenikerroittain. */
export function exerciseSeries(rows: SetRow[], slug: string): SessionPoint[] {
  const by = new Map<number, SessionPoint>();
  for (const r of rows) {
    if (r.slug !== slug) continue;
    const p = by.get(r.workoutId) ?? { date: r.date, workoutId: r.workoutId, bestWeight: 0, best1RM: 0, maxReps: 0, volume: 0 };
    p.bestWeight = Math.max(p.bestWeight, r.weightKg ?? 0);
    p.best1RM = Math.max(p.best1RM, estimate1RM(r.weightKg ?? 0, r.reps));
    p.maxReps = Math.max(p.maxReps, r.reps);
    p.volume += setVolume(r);
    by.set(r.workoutId, p);
  }
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date) || a.workoutId - b.workoutId);
}

/** Volyymi (kg × toistot) viikoittain, viikko = maanantain päivämäärä. */
export function weeklyVolume(rows: SetRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    const w = weekStart(r.date);
    out.set(w, (out.get(w) ?? 0) + setVolume(r));
  }
  return out;
}

export interface Record_ {
  slug: string;
  bestWeight: number;
  best1RM: number;
  maxReps: number;
  date: string;
}

/** Henkilökohtaiset ennätykset liikkeittäin. */
export function personalRecords(rows: SetRow[]): Map<string, Record_> {
  const out = new Map<string, Record_>();
  for (const r of rows) {
    const cur = out.get(r.slug) ?? { slug: r.slug, bestWeight: 0, best1RM: 0, maxReps: 0, date: r.date };
    const e = estimate1RM(r.weightKg ?? 0, r.reps);
    if ((r.weightKg ?? 0) > cur.bestWeight || e > cur.best1RM) cur.date = r.date;
    cur.bestWeight = Math.max(cur.bestWeight, r.weightKg ?? 0);
    cur.best1RM = Math.max(cur.best1RM, e);
    cur.maxReps = Math.max(cur.maxReps, r.reps);
    out.set(r.slug, cur);
  }
  return out;
}

export interface NewRecord {
  slug: string;
  kind: "paino" | "1rm" | "toistot";
  value: number;
  previous: number;
}

/** Uudet ennätykset juuri tehdyssä treenissä verrattuna aiempaan historiaan. */
export function findNewRecords(previous: SetRow[], current: SetRow[]): NewRecord[] {
  const before = personalRecords(previous);
  const now = personalRecords(current);
  const out: NewRecord[] = [];
  for (const [slug, r] of now) {
    const b = before.get(slug);
    if (!b) continue; // ensimmäinen kerta ei ole ennätys
    if (r.bestWeight > 0 && r.bestWeight > b.bestWeight) out.push({ slug, kind: "paino", value: r.bestWeight, previous: b.bestWeight });
    else if (r.best1RM > 0 && r.best1RM > b.best1RM + 0.01) out.push({ slug, kind: "1rm", value: r.best1RM, previous: b.best1RM });
    else if (r.bestWeight === 0 && r.maxReps > b.maxReps) out.push({ slug, kind: "toistot", value: r.maxReps, previous: b.maxReps });
  }
  return out;
}

/** Pienimmän neliösumman suora. Palauttaa null, jos pisteitä on alle kaksi tai x ei vaihtele. */
export function linearTrend(points: { x: number; y: number }[]): { slope: number; intercept: number } | null {
  const n = points.length;
  if (n < 2) return null;
  const mx = points.reduce((a, p) => a + p.x, 0) / n;
  const my = points.reduce((a, p) => a + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx };
}
