/** Painonseurannan laskenta: liukuva keskiarvo, trendi ja kaloritavoitteen automaattinen korjaus. */
import { addDays, daysBetween } from "../training/dates";
import { KCAL_PER_KG } from "./calc";

export interface WeightEntry {
  date: string;
  kg: number;
}

/** Liukuva keskiarvo: kunkin mittauksen kohdalla edellisten `days` päivän mittausten keskiarvo. */
export function movingAverage(entries: WeightEntry[], days = 7): number[] {
  return entries.map((e) => {
    const from = addDays(e.date, -(days - 1));
    const win = entries.filter((x) => x.date >= from && x.date <= e.date);
    return win.reduce((s, x) => s + x.kg, 0) / win.length;
  });
}

/**
 * Painon muutos kg/viikko viimeisten `windowDays` päivän mittauksista (pienimmän neliösumman suora).
 * Palauttaa null, jos mittauksia on liian vähän luotettavaan arvioon.
 */
export function weeklyTrend(entries: WeightEntry[], today: string, windowDays = 21): number | null {
  const from = addDays(today, -(windowDays - 1));
  const win = entries.filter((e) => e.date >= from && e.date <= today);
  if (win.length < 5 || daysBetween(win[0].date, win[win.length - 1].date) < 10) return null;
  const xs = win.map((e) => daysBetween(from, e.date));
  const ys = win.map((e) => e.kg);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (ys[i] - my);
    den += (x - mx) ** 2;
  });
  return den === 0 ? null : (num / den) * 7;
}

export interface Adjustment {
  /** Muutos päivän kaloritavoitteeseen. */
  delta: number;
  actual: number;
  target: number;
}

const MAX_STEP = 250;
const MAX_TOTAL = 600;
/** Korjausten väli päivinä, jotta edellisen korjauksen vaikutus ehtii näkyä painossa. */
export const ADJUST_INTERVAL_DAYS = 14;

/**
 * Ehdottaa kaloritavoitteen korjausta, jos paino muuttuu selvästi eri tahtia kuin tavoite.
 * Esim. pudotuksessa paino laskee liian nopeasti -> lisää kaloreita.
 */
export function suggestAdjustment(
  trend: number | null,
  targetRate: number,
  currentAdjust: number,
  adjustedOn: string | null,
  today: string,
): Adjustment | null {
  if (trend === null) return null;
  if (adjustedOn && daysBetween(adjustedOn, today) < ADJUST_INTERVAL_DAYS) return null;
  const diff = targetRate - trend;
  if (Math.abs(diff) < 0.2) return null;
  const raw = Math.round((diff * KCAL_PER_KG) / 7 / 50) * 50;
  const step = Math.max(-MAX_STEP, Math.min(MAX_STEP, raw));
  const next = Math.max(-MAX_TOTAL, Math.min(MAX_TOTAL, currentAdjust + step));
  const delta = next - currentAdjust;
  return delta === 0 ? null : { delta, actual: trend, target: targetRate };
}
