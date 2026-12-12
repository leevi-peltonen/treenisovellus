import { addDays, parseIsoDate } from "../../src/training/dates";

/** ISO-viikkonumero viikon maanantaista. */
export function isoWeekNumber(monday: string): number {
  // Viikon torstai ratkaisee, minkä vuoden viikko on.
  const thu = parseIsoDate(addDays(monday, 3));
  const jan1 = new Date(thu.getFullYear(), 0, 1);
  return Math.floor((thu.getTime() - jan1.getTime()) / 86_400_000 / 7) + 1;
}

/** Esim. "Viikko 51 · 14.–20.12." */
export function weekLabel(monday: string): string {
  const a = parseIsoDate(monday);
  const b = parseIsoDate(addDays(monday, 6));
  const range = a.getMonth() === b.getMonth() ? `${a.getDate()}.–${b.getDate()}.${b.getMonth() + 1}.` : `${a.getDate()}.${a.getMonth() + 1}.–${b.getDate()}.${b.getMonth() + 1}.`;
  return `Viikko ${isoWeekNumber(monday)} · ${range}`;
}
