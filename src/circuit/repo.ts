/** Kuntopiirien tietokantafunktiot (#90). */
import { getDb } from "../db";
import { nowLocalTimestamp, todayIso } from "../training/dates";
import type { Level } from "../training/generator";

export interface CircuitSession {
  id: number;
  date: string;
  performedAt: string;
  level: Level;
  workSec: number;
  restSec: number;
  rounds: number;
  roundsDone: number;
  intervalsDone: number;
  durationSec: number;
  exercises: string[];
}

interface Row {
  id: number;
  date: string;
  performed_at: string;
  level: string;
  work_sec: number;
  rest_sec: number;
  rounds: number;
  rounds_done: number;
  intervals_done: number;
  duration_sec: number;
  exercises: string;
}

const fromRow = (r: Row): CircuitSession => ({
  id: r.id,
  date: r.date,
  performedAt: r.performed_at,
  level: r.level as Level,
  workSec: r.work_sec,
  restSec: r.rest_sec,
  rounds: r.rounds,
  roundsDone: r.rounds_done,
  intervalsDone: r.intervals_done,
  durationSec: r.duration_sec,
  exercises: JSON.parse(r.exercises) as string[],
});

/** Tapahtuma, jolla näkymät tietävät päivittää piiritiedot. */
export const CIRCUIT_CHANGED = "kuntopiiri-muuttui";

/** Kirjaa tehdyn kuntopiirin tälle päivälle. */
export async function saveCircuitSession(s: Omit<CircuitSession, "id" | "date" | "performedAt">): Promise<number> {
  const db = await getDb();
  const res = await db.execute(
    `INSERT INTO circuit_sessions (date, performed_at, level, work_sec, rest_sec, rounds, rounds_done, intervals_done, duration_sec, exercises)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      todayIso(),
      nowLocalTimestamp(),
      s.level,
      s.workSec,
      s.restSec,
      s.rounds,
      s.roundsDone,
      s.intervalsDone,
      Math.round(s.durationSec),
      JSON.stringify(s.exercises),
    ],
  );
  window.dispatchEvent(new Event(CIRCUIT_CHANGED));
  return res.lastInsertId ?? 0;
}

/** Kuntopiirit uusimmasta vanhimpaan. */
export async function listCircuitSessions(): Promise<CircuitSession[]> {
  const db = await getDb();
  const rows = await db.select<Row[]>("SELECT * FROM circuit_sessions ORDER BY performed_at DESC, id DESC");
  return rows.map(fromRow);
}

export async function deleteCircuitSession(id: number) {
  await (await getDb()).execute("DELETE FROM circuit_sessions WHERE id = $1", [id]);
  window.dispatchEvent(new Event(CIRCUIT_CHANGED));
}
