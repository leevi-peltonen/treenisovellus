/**
 * Treenimuistutukset (#51): treenipäivänä valittuna kellonaikana Windows-ilmoitus, jos
 * treeni on vielä tekemättä. Tarkistus tehdään kerran minuutissa, kun sovellus on auki
 * tai piilossa ilmaisinalueella.
 */
import { invoke } from "@tauri-apps/api/core";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { isTauri } from "./db";
import { todayIso } from "./training/dates";
import { getActiveProgram, getSetting, listWorkouts, setSetting } from "./training/repo";
import { nextPlanned, scheduleInputFor } from "./training/schedule";
import { getReminderSettings as getBreakSettings } from "./stretching/reminder";

export interface ReminderSettings {
  enabled: boolean;
  /** "HH:MM" */
  time: string;
}

const KEY_ENABLED = "reminder.enabled";
const KEY_TIME = "reminder.time";
const KEY_LAST = "reminder.last";
export const DEFAULT_TIME = "17:00";

export async function getReminderSettings(): Promise<ReminderSettings> {
  const [enabled, time] = await Promise.all([getSetting(KEY_ENABLED), getSetting(KEY_TIME)]);
  return { enabled: enabled === "1", time: time ?? DEFAULT_TIME };
}

export async function saveReminderSettings(s: ReminderSettings): Promise<void> {
  await setSetting(KEY_ENABLED, s.enabled ? "1" : "0");
  await setSetting(KEY_TIME, s.time);
  await syncHideOnClose();
}

/**
 * Kun treeni- tai taukomuistutus on päällä, ikkunan sulkeminen piilottaa sovelluksen
 * ilmaisinalueelle, jotta muistutukset tulevat myös suljetun ikkunan jälkeen.
 */
export async function syncHideOnClose(): Promise<void> {
  if (!isTauri()) return;
  const [training, breaks] = await Promise.all([getReminderSettings(), getBreakSettings()]);
  await invoke("set_hide_on_close", { enabled: training.enabled || breaks.enabled });
}

/** Onko muistutuksen aika: treenipäivä, kellonaika ohitettu ja tänään ei vielä muistutettu. */
export function isReminderDue(s: ReminderSettings, now: Date, today: string, plannedToday: boolean, doneToday: boolean, lastSent: string | null): boolean {
  if (!s.enabled || !plannedToday || doneToday || lastSent === today) return false;
  const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return hm >= s.time;
}

async function ensurePermission(): Promise<boolean> {
  if (await isPermissionGranted()) return true;
  return (await requestPermission()) === "granted";
}

/** Lähettää ilmoituksen (myös "Kokeile"-painike). */
export async function notify(title: string, body: string): Promise<boolean> {
  if (!isTauri() || !(await ensurePermission())) return false;
  sendNotification({ title, body });
  return true;
}

async function check() {
  const s = await getReminderSettings();
  if (!s.enabled) return;
  const today = todayIso();
  const program = await getActiveProgram();
  if (!program) return;
  const workouts = await listWorkouts();
  const next = nextPlanned(scheduleInputFor(program, workouts, today));
  const plannedToday = next?.date === today;
  const doneToday = workouts.some((w) => w.date === today);
  if (!isReminderDue(s, new Date(), today, plannedToday, doneToday, await getSetting(KEY_LAST))) return;
  const day = program.days[next!.dayIndex];
  await setSetting(KEY_LAST, today);
  await notify("Treenipäivä", `Tänään vuorossa ${day?.name ?? "treeni"}${day ? ` (${day.exercises.length} liikettä)` : ""}. Treeni on vielä tekemättä.`);
}

/** Käynnistää minuutin välein tehtävän tarkistuksen. Palauttaa pysäytysfunktion. */
export function startReminders(): () => void {
  if (!isTauri()) return () => {};
  syncHideOnClose()
    .catch((e) => console.error("Muistutusasetusten lataus epäonnistui", e));
  const run = () => check().catch((e) => console.error("Muistutuksen tarkistus epäonnistui", e));
  const first = window.setTimeout(run, 5000);
  const id = window.setInterval(run, 60_000);
  return () => {
    window.clearTimeout(first);
    window.clearInterval(id);
  };
}

export async function autostartEnabled(): Promise<boolean> {
  return isTauri() ? isEnabled() : false;
}

/** Käynnistys Windowsin mukana pienennettynä ilmaisinalueelle. */
export async function setAutostart(on: boolean): Promise<void> {
  if (on) await enable();
  else await disable();
}
