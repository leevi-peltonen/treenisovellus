/** Venyttelyn tietokantafunktiot: venyttelykerrat ja asetukset. */
import { getDb } from "../db";
import { nowLocalTimestamp, todayIso } from "../training/dates";
import { getSetting, setSetting } from "../training/repo";
import { STRETCH_GEAR, type SessionType, type StretchGear } from "./generator";

export interface StretchSession {
  id: number;
  date: string;
  performedAt: string;
  routineType: SessionType;
  durationSec: number;
  stretches: string[];
}

interface Row {
  id: number;
  date: string;
  performed_at: string;
  routine_type: string;
  duration_sec: number;
  stretches: string;
}

const fromRow = (r: Row): StretchSession => ({
  id: r.id,
  date: r.date,
  performedAt: r.performed_at,
  routineType: r.routine_type as SessionType,
  durationSec: r.duration_sec,
  stretches: JSON.parse(r.stretches) as string[],
});

/** Kirjaa tehdyn venyttelykerran tälle päivälle. */
export async function saveStretchSession(s: { routineType: SessionType; durationSec: number; stretches: string[] }): Promise<number> {
  const db = await getDb();
  const res = await db.execute(
    "INSERT INTO stretch_sessions (date, performed_at, routine_type, duration_sec, stretches) VALUES ($1, $2, $3, $4, $5)",
    [todayIso(), nowLocalTimestamp(), s.routineType, Math.round(s.durationSec), JSON.stringify(s.stretches)],
  );
  // Taukomuistutus laskee seuraavan muistutuksen viimeisestä taukojumpasta.
  if (s.routineType === "taukojumppa") localStorage.setItem(LAST_BREAK_KEY, String(Date.now()));
  window.dispatchEvent(new Event(STRETCH_CHANGED));
  return res.lastInsertId ?? 0;
}

/** Venyttelykerrat uusimmasta vanhimpaan. */
export async function listStretchSessions(): Promise<StretchSession[]> {
  const db = await getDb();
  const rows = await db.select<Row[]>("SELECT * FROM stretch_sessions ORDER BY performed_at DESC, id DESC");
  return rows.map(fromRow);
}

export async function deleteStretchSession(id: number) {
  await (await getDb()).execute("DELETE FROM stretch_sessions WHERE id = $1", [id]);
  window.dispatchEvent(new Event(STRETCH_CHANGED));
}

/** Viimeisimmän taukojumpan aikaleima (ms) taukomuistutusta varten. */
export const LAST_BREAK_KEY = "treeni.lastBreakAt";

/** Tapahtuma, jolla näkymät tietävät päivittää venyttelytiedot (esim. Tänään-kortti). */
export const STRETCH_CHANGED = "venyttely-muuttui";

// --- Asetukset --------------------------------------------------------------------

export interface StretchGoal {
  /** Lantion asento -rutiineja viikossa. */
  pelvisPerWeek: number;
  /** Taukojumppa työpäivinä (ma–pe). */
  breaksOnWorkdays: boolean;
}

export const DEFAULT_GOAL: StretchGoal = { pelvisPerWeek: 3, breaksOnWorkdays: true };

export async function getStretchGoal(): Promise<StretchGoal> {
  const raw = await getSetting("stretch.goal");
  return raw ? { ...DEFAULT_GOAL, ...(JSON.parse(raw) as Partial<StretchGoal>) } : DEFAULT_GOAL;
}

export async function saveStretchGoal(goal: StretchGoal) {
  await setSetting("stretch.goal", JSON.stringify(goal));
  window.dispatchEvent(new Event(STRETCH_CHANGED));
}

/** Venyttelyn välineet. Oletuksena Leevin kotivälineet: kuminauha, kahvakuula ja tuoli. */
export async function getStretchGear(): Promise<StretchGear[]> {
  const raw = await getSetting("stretch.equipment");
  return raw ? (JSON.parse(raw) as StretchGear[]).filter((g) => STRETCH_GEAR.includes(g)) : [...STRETCH_GEAR];
}

export async function saveStretchGear(gear: StretchGear[]) {
  await setSetting("stretch.equipment", JSON.stringify(gear));
}
