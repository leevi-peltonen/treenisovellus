/**
 * Taukomuistutus istumatyöhön (#65): työaikana muistutetaan taukojumpasta tietyin välein.
 * Logiikka on puhdasta, jotta sen voi testata; ajastus ja ilmoitus ovat BreakReminder-komponentissa.
 */
import { getSetting, setSetting } from "../training/repo";

export interface ReminderSettings {
  enabled: boolean;
  /** Muistutusväli minuutteina. */
  intervalMin: 30 | 45 | 60 | 90;
  /** ISO-viikonpäivät 1–7. */
  weekdays: number[];
  /** Työaika tunteina, esim. 8 → 17. */
  startHour: number;
  endHour: number;
}

export const INTERVALS = [30, 45, 60, 90] as const;
export const DEFAULT_REMINDER: ReminderSettings = { enabled: false, intervalMin: 60, weekdays: [1, 2, 3, 4, 5], startHour: 8, endHour: 17 };
/** "Myöhemmin" siirtää muistutusta näin monta minuuttia. */
export const SNOOZE_MIN = 15;

const isoDay = (d: Date) => (d.getDay() === 0 ? 7 : d.getDay());

/** Onko hetki työaikaa. */
export function isWorkTime(s: ReminderSettings, now: Date): boolean {
  const h = now.getHours() + now.getMinutes() / 60;
  return s.weekdays.includes(isoDay(now)) && h >= s.startHour && h < s.endHour;
}

/**
 * Seuraavan muistutuksen hetki (ms) tai null, jos muistutuksia ei tule. Väli lasketaan
 * viimeisestä taukojumpasta tai työajan alusta, ja "myöhemmin" siirtää sitä eteenpäin.
 */
export function nextReminderAt(s: ReminderSettings, now: Date, lastBreakAt: number | null, snoozeUntil: number | null): number | null {
  if (!s.enabled || !isWorkTime(s, now)) return null;
  const dayStart = new Date(now);
  dayStart.setHours(s.startHour, 0, 0, 0);
  const from = Math.max(dayStart.getTime(), lastBreakAt ?? 0);
  let at = from + s.intervalMin * 60_000;
  if (snoozeUntil && snoozeUntil > at) at = snoozeUntil;
  const end = new Date(now);
  end.setHours(s.endHour, 0, 0, 0);
  return at < end.getTime() ? at : null;
}

/** Montako taukoa työpäivään mahtuu (Tänään-näkymän "3/6 taukoa"). */
export function plannedBreaks(s: ReminderSettings): number {
  return Math.max(1, Math.floor(((s.endHour - s.startHour) * 60) / s.intervalMin) - 1);
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  try {
    const raw = await getSetting("stretch.reminder");
    return raw ? { ...DEFAULT_REMINDER, ...(JSON.parse(raw) as Partial<ReminderSettings>) } : DEFAULT_REMINDER;
  } catch {
    return DEFAULT_REMINDER;
  }
}

export const REMINDER_CHANGED = "taukomuistutus-muuttui";

export async function saveReminderSettings(s: ReminderSettings) {
  await setSetting("stretch.reminder", JSON.stringify(s));
  window.dispatchEvent(new Event(REMINDER_CHANGED));
}

/** Onko treeni tai venyttely käynnissä: silloin ei muistuteta. */
export function busy(): boolean {
  return localStorage.getItem("treeni.activeWorkout") !== null || document.body.dataset.stretching === "1";
}
