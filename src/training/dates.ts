/** Päivämäärät käsitellään paikallisina merkkijonoina muodossa YYYY-MM-DD. */

const pad = (n: number) => String(n).padStart(2, "0");

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

/** Paikallinen aikaleima muodossa YYYY-MM-DD HH:MM:SS. */
export function nowLocalTimestamp(): string {
  const d = new Date();
  return `${toIsoDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function parseIsoDate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseIsoDate(s);
  d.setDate(d.getDate() + n);
  return toIsoDate(d);
}

/** ISO-viikonpäivä: 1 = maanantai … 7 = sunnuntai. */
export function isoWeekday(s: string): number {
  const wd = parseIsoDate(s).getDay();
  return wd === 0 ? 7 : wd;
}

/** Viikon maanantai. */
export function weekStart(s: string): string {
  return addDays(s, 1 - isoWeekday(s));
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseIsoDate(b).getTime() - parseIsoDate(a).getTime()) / 86_400_000);
}

export const WEEKDAY_SHORT = ["ma", "ti", "ke", "to", "pe", "la", "su"];
export const MONTHS = [
  "tammikuu", "helmikuu", "maaliskuu", "huhtikuu", "toukokuu", "kesäkuu",
  "heinäkuu", "elokuu", "syyskuu", "lokakuu", "marraskuu", "joulukuu",
];
const WEEKDAY_LONG = ["maanantai", "tiistai", "keskiviikko", "torstai", "perjantai", "lauantai", "sunnuntai"];

/** Esim. "ke 16.12." */
export function formatShort(s: string): string {
  const d = parseIsoDate(s);
  return `${WEEKDAY_SHORT[isoWeekday(s) - 1]} ${d.getDate()}.${d.getMonth() + 1}.`;
}

/** Esim. "keskiviikko 16.12.2026" */
export function formatLong(s: string): string {
  const d = parseIsoDate(s);
  return `${WEEKDAY_LONG[isoWeekday(s) - 1]} ${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}
