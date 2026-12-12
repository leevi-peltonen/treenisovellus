/**
 * Tavoitteet ja ennuste (#49). Ennuste lasketaan liikkeen kehityksen trendistä:
 * painotavoitteessa arvioidusta 1RM:stä, toisto- ja aikatavoitteessa parhaasta sarjasta.
 */
import { getDb } from "../db";
import { syncExercises } from "../exerciseStore";
import { addDays, daysBetween } from "./dates";
import { metaFor } from "./meta";
import { estimate1RM, exerciseSeries, linearTrend, type SetRow } from "./stats";

export type GoalKind = "paino" | "toistot" | "aika";

export interface Goal {
  id: number;
  slug: string;
  kind: GoalKind;
  /** kg (paino) tai toistot / sekunnit. */
  targetValue: number;
  /** Painotavoitteen toistot. */
  targetReps: number | null;
  deadline: string | null;
  createdAt: string;
  achievedAt: string | null;
}

export type GoalStatus = "saavutettu" | "aikataulussa" | "jaljessa" | "ei-arviota";
export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  saavutettu: "Saavutettu",
  aikataulussa: "Aikataulussa",
  jaljessa: "Jäljessä",
  "ei-arviota": "Ei vielä arviota",
};

/** Trendi lasketaan näin monen päivän ajalta. */
export const TREND_DAYS = 56;
/** Ennustetta pidemmälle ei arvioida. */
export const MAX_FORECAST_DAYS = 365;

/** Tavoitteen laji liikkeen mukaan: painoliike, aikaliike tai toistoliike. */
export function goalKindFor(slug: string): GoalKind {
  const m = metaFor(slug);
  if (m.unit === "sekunnit") return "aika";
  return m.load === "kehonpaino" ? "toistot" : "paino";
}

type SetLike = { reps: number; weightKg: number | null };

/** Täyttääkö sarja tavoitteen. */
export function meetsGoal(g: Pick<Goal, "kind" | "targetValue" | "targetReps">, s: SetLike): boolean {
  if (g.kind === "paino") return (s.weightKg ?? 0) >= g.targetValue && s.reps >= (g.targetReps ?? 1);
  return s.reps >= g.targetValue;
}

/** Tavoitteen mittari luvuksi: paino × toistot muutetaan arvioiduksi 1RM:ksi, jotta eri toistomäärät ovat vertailukelpoisia. */
export function goalTargetMetric(g: Pick<Goal, "kind" | "targetValue" | "targetReps">): number {
  return g.kind === "paino" ? estimate1RM(g.targetValue, g.targetReps ?? 1) : g.targetValue;
}

export interface GoalProgress {
  /** Nykyinen taso samassa mittarissa kuin tavoite (trendin arvo tänään tai paras tulos). */
  current: number;
  target: number;
  /** 0–1 */
  share: number;
  forecast: string | null;
  status: GoalStatus;
  achievedOn: string | null;
}

/** Tavoitteen tila ja ennuste. `rows` = kaikki kirjatut sarjat. */
export function goalProgress(g: Goal, rows: SetRow[], today: string): GoalProgress {
  const target = goalTargetMetric(g);
  const own = rows.filter((r) => r.slug === g.slug);
  const hit = own.find((r) => meetsGoal(g, r));
  const series = exerciseSeries(own, g.slug).map((p) => ({ date: p.date, y: g.kind === "paino" ? p.best1RM : p.maxReps }));
  const best = series.reduce((m, p) => Math.max(m, p.y), 0);
  const achievedOn = g.achievedAt?.slice(0, 10) ?? hit?.date ?? null;
  if (achievedOn) return { current: Math.max(best, target), target, share: 1, forecast: null, status: "saavutettu", achievedOn };

  const from = addDays(today, -TREND_DAYS);
  const recent = series.filter((p) => p.date >= from).map((p) => ({ x: daysBetween(from, p.date), y: p.y }));
  const span = recent.length ? recent[recent.length - 1].x - recent[0].x : 0;
  const trend = recent.length >= 3 && span >= 7 ? linearTrend(recent) : null;
  const share = target > 0 ? Math.min(1, best / target) : 0;
  if (!trend) return { current: best, target, share, forecast: null, status: "ei-arviota", achievedOn: null };

  const now = trend.intercept + trend.slope * TREND_DAYS;
  let forecast: string | null = null;
  if (trend.slope > 0) {
    const days = Math.max(1, Math.ceil((target - Math.max(now, best)) / trend.slope));
    if (days <= MAX_FORECAST_DAYS) forecast = addDays(today, days);
  }
  const late = !forecast || (g.deadline !== null && forecast > g.deadline);
  return { current: best, target, share, forecast, status: late ? "jaljessa" : "aikataulussa", achievedOn: null };
}

/** Tavoitteen teksti, esim. "22 kg × 8" tai "20 toistoa". */
export function goalText(g: Pick<Goal, "kind" | "targetValue" | "targetReps">): string {
  const n = (v: number) => String(v).replace(".", ",");
  if (g.kind === "paino") return `${n(g.targetValue)} kg × ${g.targetReps ?? 1}`;
  return g.kind === "aika" ? `${n(g.targetValue)} s` : `${n(g.targetValue)} toistoa`;
}

// --- Tietokanta ---------------------------------------------------------------------

async function db() {
  const d = await getDb();
  await syncExercises();
  return d;
}

interface GoalRow {
  id: number;
  slug: string;
  kind: string;
  target_value: number;
  target_reps: number | null;
  deadline: string | null;
  created_at: string;
  achieved_at: string | null;
}

export async function listGoals(): Promise<Goal[]> {
  const rows = await (await db()).select<GoalRow[]>(
    `SELECT g.id, e.slug, g.kind, g.target_value, g.target_reps, g.deadline, g.created_at, g.achieved_at
       FROM goals g JOIN exercises e ON e.id = g.exercise_id
      ORDER BY g.achieved_at IS NOT NULL, g.created_at`,
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    kind: r.kind as GoalKind,
    targetValue: r.target_value,
    targetReps: r.target_reps,
    deadline: r.deadline,
    createdAt: r.created_at,
    achievedAt: r.achieved_at,
  }));
}

export async function addGoal(g: Pick<Goal, "slug" | "kind" | "targetValue" | "targetReps" | "deadline">): Promise<void> {
  await (await db()).execute(
    `INSERT INTO goals (exercise_id, kind, target_value, target_reps, deadline)
     SELECT id, $1, $2, $3, $4 FROM exercises WHERE slug = $5`,
    [g.kind, g.targetValue, g.kind === "paino" ? g.targetReps : null, g.deadline, g.slug],
  );
}

export async function deleteGoal(id: number): Promise<void> {
  await (await db()).execute("DELETE FROM goals WHERE id = $1", [id]);
}

/** Merkitsee juuri tehdyssä treenissä täyttyneet tavoitteet saavutetuiksi ja palauttaa ne. */
export async function markAchievedGoals(sets: (SetLike & { slug: string })[], date: string): Promise<Goal[]> {
  const open = (await listGoals()).filter((g) => !g.achievedAt);
  const done = open.filter((g) => sets.some((s) => s.slug === g.slug && meetsGoal(g, s)));
  const d = await db();
  for (const g of done) await d.execute("UPDATE goals SET achieved_at = $1 WHERE id = $2", [date, g.id]);
  return done.map((g) => ({ ...g, achievedAt: date }));
}
