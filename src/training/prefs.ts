/**
 * Tuntuma (#45), vältettävät liikkeet (#46) ja päivän vire (#47): tyypit, tekstit ja
 * tietokantafunktiot.
 */
import { getDb } from "../db";
import { syncExercises } from "../exerciseStore";
import { getSetting, setSetting } from "./repo";

export const FEELS = ["kevyt", "sopiva", "raskas"] as const;
export type Feel = (typeof FEELS)[number];
export const FEEL_LABEL: Record<Feel, string> = { kevyt: "Kevyt", sopiva: "Sopiva", raskas: "Raskas" };

export const AVOID_KINDS = ["sattuu", "en-tykkaa"] as const;
export type AvoidKind = (typeof AVOID_KINDS)[number];
export const AVOID_LABEL: Record<AvoidKind, string> = { sattuu: "Sattuu", "en-tykkaa": "En tykkää" };

/** Päivän vire 1–3 (1 = huono). */
export interface Readiness {
  sleep: number;
  energy: number;
}
export const READINESS_LABEL = ["", "Huono", "Ok", "Hyvä"];
/** Huono päivä: uni tai energia on huono. */
export const isLowReadiness = (r: Readiness | null | undefined) => !!r && (r.sleep <= 1 || r.energy <= 1);

async function db() {
  const d = await getDb();
  await syncExercises();
  return d;
}

// --- Tuntuma ----------------------------------------------------------------------

/** Treenin liikkeiden tuntumat (slug → tuntuma). */
export async function workoutFeels(workoutId: number): Promise<Map<string, Feel>> {
  const rows = await (await db()).select<{ slug: string; feel: string }[]>(
    `SELECT e.slug, f.feel FROM exercise_feel f JOIN exercises e ON e.id = f.exercise_id WHERE f.workout_id = $1`,
    [workoutId],
  );
  return new Map(rows.map((r) => [r.slug, r.feel as Feel]));
}

/** Tallentaa treenin tuntumat; kutsutaan treenin tallennuksen jälkeen. */
export async function saveFeels(workoutId: number, feels: Record<string, Feel>) {
  const d = await db();
  for (const [slug, feel] of Object.entries(feels)) {
    await d.execute(
      `INSERT INTO exercise_feel (workout_id, exercise_id, feel)
       SELECT $1, id, $2 FROM exercises WHERE slug = $3
       ON CONFLICT(workout_id, exercise_id) DO UPDATE SET feel = excluded.feel`,
      [workoutId, feel, slug],
    );
  }
}

// --- Vältettävät liikkeet -----------------------------------------------------------

export interface AvoidedExercise {
  slug: string;
  kind: AvoidKind;
  createdAt: string;
}

export async function listAvoided(): Promise<AvoidedExercise[]> {
  const rows = await (await db()).select<{ slug: string; kind: string; created_at: string }[]>(
    `SELECT e.slug, p.kind, p.created_at FROM exercise_prefs p JOIN exercises e ON e.id = p.exercise_id ORDER BY p.created_at DESC`,
  );
  return rows.map((r) => ({ slug: r.slug, kind: r.kind as AvoidKind, createdAt: r.created_at }));
}

/** Merkitsee liikkeen vältettäväksi tai poistaa merkinnän (kind = null). */
export async function setAvoided(slug: string, kind: AvoidKind | null) {
  const d = await db();
  if (kind === null) {
    await d.execute("DELETE FROM exercise_prefs WHERE exercise_id = (SELECT id FROM exercises WHERE slug = $1)", [slug]);
    return;
  }
  await d.execute(
    `INSERT INTO exercise_prefs (exercise_id, kind) SELECT id, $1 FROM exercises WHERE slug = $2
     ON CONFLICT(exercise_id) DO UPDATE SET kind = excluded.kind`,
    [kind, slug],
  );
}

// --- Vire -------------------------------------------------------------------------

const ASK_KEY = "readiness.ask";

/** Kysytäänkö vire ennen treeniä (oletus kyllä). */
export async function askReadiness(): Promise<boolean> {
  return (await getSetting(ASK_KEY)) !== "0";
}

export async function setAskReadiness(on: boolean) {
  await setSetting(ASK_KEY, on ? "1" : "0");
}
