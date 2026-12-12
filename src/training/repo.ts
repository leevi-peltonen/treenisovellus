/** Treeniohjelmien ja treenikirjausten tietokantafunktiot. */
import { getDb, type Db } from "../db";
import { syncExercises } from "../exerciseStore";
import { nowLocalTimestamp, todayIso } from "./dates";
import { GOALS, LEVELS, type GeneratedProgram, type Goal, type Level, type ProgramSettings } from "./generator";
import { SEXES, type Sex } from "../diet/calc";
import { oneOf } from "../parse";
import type { LoggedSet, SessionMeta } from "./progression";
import type { SetRow } from "./stats";
import { HOME_INVENTORY, parseInventory, type Inventory } from "./inventory";
import type { Feel } from "./prefs";

async function db(): Promise<Db> {
  const d = await getDb();
  await syncExercises();
  return d;
}

let slugIds: Promise<Map<string, number>> | null = null;
async function idForSlug(slug: string): Promise<number> {
  slugIds ??= db()
    .then((d) => d.select<{ id: number; slug: string }[]>("SELECT id, slug FROM exercises WHERE slug IS NOT NULL"))
    .then((rows) => new Map(rows.map((r) => [r.slug, r.id])));
  const ids = await slugIds;
  let id = ids.get(slug);
  if (id === undefined) {
    // Oma liike (#11) voi olla lisätty välimuistin täytön jälkeen.
    const [row] = await (await db()).select<{ id: number }[]>("SELECT id FROM exercises WHERE slug = $1", [slug]);
    if (!row) throw new Error(`Tuntematon liike: ${slug}`);
    id = row.id;
    ids.set(slug, id);
  }
  return id;
}

// --- Tyypit ------------------------------------------------------------------------

export interface ProgramExercise {
  id: number;
  dayId: number;
  slug: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  weightKg: number | null;
  restSec: number;
  position: number;
}

export interface ProgramDay {
  id: number;
  name: string;
  position: number;
  exercises: ProgramExercise[];
}

export interface ProgramSummary {
  id: number;
  name: string;
  level: Level | null;
  goal: Goal | null;
  equipment: string[];
  weekdays: number[];
  isActive: boolean;
  startDate: string;
  blockWeeks: number;
  variation: number;
}

export interface Program extends ProgramSummary {
  days: ProgramDay[];
}

export interface WorkoutSummary {
  id: number;
  date: string;
  performedAt: string;
  programId: number | null;
  dayId: number | null;
  dayName: string | null;
  notes: string | null;
  durationSec: number | null;
  setCount: number;
  volume: number;
  /** Kevennysviikon treeni (#39). */
  deload: boolean;
  /** Aikabudjetilla lyhennetty treeni (#42). */
  shortened: boolean;
  /** Päivän vire 1–3 (#47), null jos ei kysytty. */
  sleep: number | null;
  energy: number | null;
}

export interface WorkoutSet {
  id: number;
  slug: string;
  setNumber: number;
  reps: number;
  weightKg: number | null;
}

// --- Ohjelmat -------------------------------------------------------------------------

type ProgramDbRow = {
  id: number;
  name: string;
  level: string | null;
  goal: string | null;
  equipment: string | null;
  weekdays: string | null;
  is_active: number;
  start_date: string | null;
  created_at: string;
  block_weeks: number;
  variation: number;
};

const toSummary = (r: ProgramDbRow): ProgramSummary => ({
  id: r.id,
  name: r.name,
  level: oneOf(LEVELS, r.level),
  goal: oneOf(GOALS, r.goal),
  equipment: r.equipment ? JSON.parse(r.equipment) : [],
  weekdays: (r.weekdays ?? "").split(",").filter(Boolean).map(Number),
  isActive: !!r.is_active,
  startDate: r.start_date ?? r.created_at.slice(0, 10),
  blockWeeks: r.block_weeks,
  variation: r.variation,
});

export async function listPrograms(): Promise<ProgramSummary[]> {
  const d = await db();
  const rows = await d.select<ProgramDbRow[]>("SELECT * FROM programs ORDER BY is_active DESC, id DESC");
  return rows.map(toSummary);
}

export async function getProgram(id: number): Promise<Program | null> {
  const d = await db();
  const [row] = await d.select<ProgramDbRow[]>("SELECT * FROM programs WHERE id = $1", [id]);
  if (!row) return null;
  const days = await d.select<{ id: number; name: string; position: number }[]>(
    "SELECT id, name, position FROM program_days WHERE program_id = $1 ORDER BY position, id",
    [id],
  );
  const exercises = await d.select<
    { id: number; day_id: number; slug: string; sets: number; reps: number; reps_max: number | null; weight_kg: number | null; rest_sec: number; position: number }[]
  >(
    `SELECT pe.id, pe.day_id, e.slug, pe.sets, pe.reps, pe.reps_max, pe.weight_kg, pe.rest_sec, pe.position
       FROM program_exercises pe
       JOIN program_days pd ON pd.id = pe.day_id
       JOIN exercises e ON e.id = pe.exercise_id
      WHERE pd.program_id = $1
      ORDER BY pe.position, pe.id`,
    [id],
  );
  return {
    ...toSummary(row),
    days: days.map((day) => ({
      ...day,
      exercises: exercises
        .filter((e) => e.day_id === day.id)
        .map((e) => ({
          id: e.id,
          dayId: e.day_id,
          slug: e.slug,
          sets: e.sets,
          repsMin: e.reps,
          repsMax: e.reps_max ?? e.reps,
          weightKg: e.weight_kg,
          restSec: e.rest_sec,
          position: e.position,
        })),
    })),
  };
}

export async function getActiveProgram(): Promise<Program | null> {
  const d = await db();
  const [row] = await d.select<{ id: number }[]>("SELECT id FROM programs ORDER BY is_active DESC, id DESC LIMIT 1");
  return row ? getProgram(row.id) : null;
}

/** Tallentaa generaattorin tuottaman ohjelman ja asettaa sen aktiiviseksi. */
export async function createProgram(settings: ProgramSettings, generated: GeneratedProgram, name = generated.name): Promise<number> {
  const d = await db();
  await d.execute("UPDATE programs SET is_active = 0");
  const res = await d.execute(
    `INSERT INTO programs (name, level, goal, equipment, weekdays, is_active, start_date, variation)
     VALUES ($1, $2, $3, $4, $5, 1, $6, $7)`,
    [name, settings.level, settings.goal, JSON.stringify(settings.equipment), [...settings.weekdays].sort().join(","), todayIso(), settings.variation ?? 0],
  );
  const programId = Number(res.lastInsertId);
  for (const [i, day] of generated.days.entries()) {
    const dayRes = await d.execute("INSERT INTO program_days (program_id, name, position) VALUES ($1, $2, $3)", [programId, day.name, i]);
    const dayId = Number(dayRes.lastInsertId);
    for (const [j, e] of day.exercises.entries()) {
      await d.execute(
        `INSERT INTO program_exercises (day_id, exercise_id, sets, reps, reps_max, weight_kg, rest_sec, position)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [dayId, await idForSlug(e.slug), e.sets, e.repsMin, e.repsMax, e.weightKg, e.restSec, j],
      );
    }
  }
  return programId;
}

export async function setActiveProgram(id: number) {
  const d = await db();
  await d.execute("UPDATE programs SET is_active = CASE WHEN id = $1 THEN 1 ELSE 0 END", [id]);
}

export async function renameProgram(id: number, name: string) {
  await (await db()).execute("UPDATE programs SET name = $1 WHERE id = $2", [name, id]);
}

export async function setProgramWeekdays(id: number, weekdays: number[]) {
  await (await db()).execute("UPDATE programs SET weekdays = $1 WHERE id = $2", [[...weekdays].sort().join(","), id]);
}

export async function deleteProgram(id: number) {
  const d = await db();
  await d.execute("DELETE FROM programs WHERE id = $1", [id]);
  const [active] = await d.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM programs WHERE is_active = 1");
  if (!active?.n) await d.execute("UPDATE programs SET is_active = 1 WHERE id = (SELECT MAX(id) FROM programs)");
}

// --- Päivät -------------------------------------------------------------------------

async function reorder(table: "program_days" | "program_exercises", ids: number[]) {
  const d = await db();
  for (const [i, id] of ids.entries()) await d.execute(`UPDATE ${table} SET position = $1 WHERE id = $2`, [i, id]);
}

function moved<T extends { id: number }>(items: T[], id: number, dir: -1 | 1): number[] | null {
  const i = items.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= items.length) return null;
  const ids = items.map((x) => x.id);
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return ids;
}

export async function addDay(program: Program, name: string) {
  await (await db()).execute("INSERT INTO program_days (program_id, name, position) VALUES ($1, $2, $3)", [program.id, name, program.days.length]);
}

export async function renameDay(id: number, name: string) {
  await (await db()).execute("UPDATE program_days SET name = $1 WHERE id = $2", [name, id]);
}

export async function deleteDay(id: number) {
  await (await db()).execute("DELETE FROM program_days WHERE id = $1", [id]);
}

export async function moveDay(program: Program, id: number, dir: -1 | 1) {
  const ids = moved(program.days, id, dir);
  if (ids) await reorder("program_days", ids);
}

// --- Ohjelman liikkeet --------------------------------------------------------------

export async function addProgramExercise(day: ProgramDay, slug: string, values: Omit<ProgramExercise, "id" | "dayId" | "slug" | "position">) {
  await (await db()).execute(
    `INSERT INTO program_exercises (day_id, exercise_id, sets, reps, reps_max, weight_kg, rest_sec, position)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [day.id, await idForSlug(slug), values.sets, values.repsMin, values.repsMax, values.weightKg, values.restSec, day.exercises.length],
  );
}

export async function updateProgramExercise(e: ProgramExercise) {
  await (await db()).execute(
    "UPDATE program_exercises SET exercise_id = $1, sets = $2, reps = $3, reps_max = $4, weight_kg = $5, rest_sec = $6 WHERE id = $7",
    [await idForSlug(e.slug), e.sets, e.repsMin, Math.max(e.repsMin, e.repsMax), e.weightKg, e.restSec, e.id],
  );
}

export async function deleteProgramExercise(id: number) {
  await (await db()).execute("DELETE FROM program_exercises WHERE id = $1", [id]);
}

export async function moveProgramExercise(day: ProgramDay, id: number, dir: -1 | 1) {
  const ids = moved(day.exercises, id, dir);
  if (ids) await reorder("program_exercises", ids);
}

// --- Treenit --------------------------------------------------------------------------

type WorkoutDbRow = {
  id: number;
  performed_at: string;
  program_id: number | null;
  day_id: number | null;
  day_name: string | null;
  notes: string | null;
  duration_sec: number | null;
  set_count: number;
  volume: number | null;
  deload: number;
  shortened: number;
  sleep: number | null;
  energy: number | null;
};

const WORKOUT_SELECT = `
  SELECT w.id, w.performed_at, w.program_id, w.day_id, w.day_name, w.notes, w.duration_sec, w.deload, w.shortened, w.sleep, w.energy,
         COUNT(ws.id) AS set_count, COALESCE(SUM(ws.reps * COALESCE(ws.weight_kg, 0)), 0) AS volume
    FROM workouts w LEFT JOIN workout_sets ws ON ws.workout_id = w.id`;

const toWorkout = (r: WorkoutDbRow): WorkoutSummary => ({
  id: r.id,
  date: r.performed_at.slice(0, 10),
  performedAt: r.performed_at,
  programId: r.program_id,
  dayId: r.day_id,
  dayName: r.day_name,
  notes: r.notes,
  durationSec: r.duration_sec,
  setCount: r.set_count,
  volume: r.volume ?? 0,
  deload: !!r.deload,
  shortened: !!r.shortened,
  sleep: r.sleep,
  energy: r.energy,
});

export async function listWorkouts(): Promise<WorkoutSummary[]> {
  const rows = await (await db()).select<WorkoutDbRow[]>(`${WORKOUT_SELECT} GROUP BY w.id ORDER BY w.performed_at DESC, w.id DESC`);
  return rows.map(toWorkout);
}

export async function getWorkoutSets(workoutId: number): Promise<WorkoutSet[]> {
  const rows = await (await db()).select<{ id: number; slug: string; set_number: number; reps: number; weight_kg: number | null }[]>(
    `SELECT ws.id, e.slug, ws.set_number, ws.reps, ws.weight_kg
       FROM workout_sets ws JOIN exercises e ON e.id = ws.exercise_id
      WHERE ws.workout_id = $1 ORDER BY ws.id`,
    [workoutId],
  );
  return rows.map((r) => ({ id: r.id, slug: r.slug, setNumber: r.set_number, reps: r.reps, weightKg: r.weight_kg }));
}

export interface NewWorkout {
  programId: number | null;
  dayId: number | null;
  dayName: string | null;
  performedAt?: string;
  notes: string;
  durationSec: number;
  sets: { slug: string; reps: number; weightKg: number | null }[];
  deload?: boolean;
  shortened?: boolean;
  sleep?: number | null;
  energy?: number | null;
}

export async function saveWorkout(w: NewWorkout): Promise<number> {
  const d = await db();
  const res = await d.execute(
    `INSERT INTO workouts (program_id, day_id, day_name, performed_at, notes, duration_sec, deload, shortened, sleep, energy)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      w.programId,
      w.dayId,
      w.dayName,
      w.performedAt ?? nowLocalTimestamp(),
      w.notes || null,
      w.durationSec,
      w.deload ? 1 : 0,
      w.shortened ? 1 : 0,
      w.sleep ?? null,
      w.energy ?? null,
    ],
  );
  const id = Number(res.lastInsertId);
  const counters = new Map<string, number>();
  for (const s of w.sets) {
    const n = (counters.get(s.slug) ?? 0) + 1;
    counters.set(s.slug, n);
    await d.execute("INSERT INTO workout_sets (workout_id, exercise_id, set_number, reps, weight_kg) VALUES ($1, $2, $3, $4, $5)", [
      id,
      await idForSlug(s.slug),
      n,
      s.reps,
      s.weightKg,
    ]);
  }
  return id;
}

export async function updateWorkoutSet(s: WorkoutSet) {
  await (await db()).execute("UPDATE workout_sets SET reps = $1, weight_kg = $2 WHERE id = $3", [s.reps, s.weightKg, s.id]);
}

export async function deleteWorkoutSet(id: number) {
  await (await db()).execute("DELETE FROM workout_sets WHERE id = $1", [id]);
}

export async function updateWorkoutNotes(id: number, notes: string) {
  await (await db()).execute("UPDATE workouts SET notes = $1 WHERE id = $2", [notes || null, id]);
}

export async function deleteWorkout(id: number) {
  await (await db()).execute("DELETE FROM workouts WHERE id = $1", [id]);
}

export interface ExerciseHistory {
  /** Kerrat uusimmasta vanhimpaan, kunkin kerran sarjat järjestyksessä. */
  sets: LoggedSet[][];
  /** Kertojen päivämäärät ja tyyppi samassa järjestyksessä. */
  sessions: SessionMeta[];
}

/**
 * Liikkeiden aiemmat kerrat uusimmasta vanhimpaan (enintään `limit` kertaa per liike).
 * Kevennysviikon treenit ohitetaan, jotta progressio jatkuu niitä edeltäneistä painoista (#39).
 */
export async function exerciseHistoryWithMeta(slugs: string[], limit = 4, excludeWorkoutId?: number): Promise<Map<string, ExerciseHistory>> {
  const out = new Map<string, ExerciseHistory>();
  if (slugs.length === 0) return out;
  const placeholders = slugs.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await (await db()).select<
    { slug: string; workout_id: number; performed_at: string; shortened: number; feel: string | null; reps: number; weight_kg: number | null }[]
  >(
    `SELECT e.slug, ws.workout_id, w.performed_at, w.shortened, f.feel, ws.reps, ws.weight_kg
       FROM workout_sets ws
       JOIN workouts w ON w.id = ws.workout_id
       JOIN exercises e ON e.id = ws.exercise_id
       LEFT JOIN exercise_feel f ON f.workout_id = w.id AND f.exercise_id = e.id
      WHERE e.slug IN (${placeholders}) AND w.deload = 0
      ORDER BY w.performed_at DESC, w.id DESC, ws.set_number, ws.id`,
    slugs,
  );
  const seen = new Map<string, number[]>();
  for (const r of rows) {
    if (r.workout_id === excludeWorkoutId) continue;
    const ids = seen.get(r.slug) ?? [];
    if (!ids.includes(r.workout_id)) {
      if (ids.length >= limit) continue;
      ids.push(r.workout_id);
      seen.set(r.slug, ids);
      const h = out.get(r.slug) ?? { sets: [], sessions: [] };
      h.sets.push([]);
      h.sessions.push({ date: r.performed_at.slice(0, 10), shortened: !!r.shortened, feel: (r.feel as Feel | null) ?? undefined });
      out.set(r.slug, h);
    }
    const h = out.get(r.slug)!;
    if (ids.at(-1) === r.workout_id) h.sets[h.sets.length - 1].push({ reps: r.reps, weightKg: r.weight_kg });
  }
  return out;
}

/** Liikkeiden aiemmat kerrat uusimmasta vanhimpaan (enintään `limit` kertaa per liike). */
export async function exerciseHistory(slugs: string[], limit = 3, excludeWorkoutId?: number): Promise<Map<string, LoggedSet[][]>> {
  const full = await exerciseHistoryWithMeta(slugs, limit, excludeWorkoutId);
  return new Map([...full].map(([slug, h]) => [slug, h.sets]));
}

/** Kaikkien treenien päivämäärät (tauon tunnistukseen, #38). */
export async function workoutDates(): Promise<string[]> {
  const rows = await (await db()).select<{ d: string }[]>("SELECT DISTINCT substr(performed_at, 1, 10) AS d FROM workouts ORDER BY d DESC");
  return rows.map((r) => r.d);
}

/** Kaikki kirjatut sarjat tilastoja varten. */
export async function allSets(): Promise<SetRow[]> {
  const rows = await (await db()).select<{ workout_id: number; performed_at: string; slug: string; reps: number; weight_kg: number | null }[]>(
    `SELECT ws.workout_id, w.performed_at, e.slug, ws.reps, ws.weight_kg
       FROM workout_sets ws JOIN workouts w ON w.id = ws.workout_id JOIN exercises e ON e.id = ws.exercise_id
      ORDER BY w.performed_at, ws.id`,
  );
  return rows.map((r) => ({ workoutId: r.workout_id, date: r.performed_at.slice(0, 10), slug: r.slug, reps: r.reps, weightKg: r.weight_kg }));
}

// --- Asetukset ja profiili ------------------------------------------------------------

export async function getSetting(key: string): Promise<string | null> {
  const [row] = await (await db()).select<{ value: string }[]>("SELECT value FROM settings WHERE key = $1", [key]);
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string) {
  await (await db()).execute(
    "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value],
  );
}

export interface Profile {
  sex: Sex | null;
  weightKg: number | null;
}

export async function getProfile(): Promise<Profile> {
  const [row] = await (await db()).select<{ sex: string | null; weight_kg: number | null }[]>("SELECT sex, weight_kg FROM profile WHERE id = 1");
  return { sex: oneOf(SEXES, row?.sex), weightKg: row?.weight_kg ?? null };
}

export async function saveProfile(p: Profile) {
  await (await db()).execute(
    `INSERT INTO profile (id, sex, weight_kg) VALUES (1, $1, $2)
     ON CONFLICT(id) DO UPDATE SET sex = excluded.sex, weight_kg = excluded.weight_kg`,
    [p.sex, p.weightKg],
  );
}

// --- Välinevarasto (#37) ------------------------------------------------------------

const INVENTORY_KEY = "inventory";

/** Omat välineet ja painot. Jos niitä ei ole vielä tallennettu, oletuksena kotivälineet. */
export async function getInventory(): Promise<Inventory> {
  return parseInventory(await getSetting(INVENTORY_KEY)) ?? HOME_INVENTORY;
}

export async function saveInventory(inv: Inventory) {
  await setSetting(INVENTORY_KEY, JSON.stringify(inv));
}
