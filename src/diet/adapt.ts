/** Mukautuvan kaloritavoitteen tallennus (#52): korjaus tehdään itse, ja sen voi hylätä. */
import { addDays, daysBetween } from "../training/dates";
import { getSetting, setSetting } from "../training/repo";
import type { CompleteProfile } from "./calc";
import { dailyTotals, listWeights, saveDietProfile } from "./repo";
import { ADJUST_INTERVAL_DAYS, EXPENDITURE_WINDOW, adaptiveChange, estimateExpenditure } from "./weight";

export interface AdaptRecord {
  date: string;
  from: number;
  to: number;
  prevAdjust: number;
  tdee: number;
  intake: number;
  trend: number;
  loggedDays: number;
  /** Käyttäjä on kuitannut tai hylännyt muutoksen. */
  closed: boolean;
  rejected: boolean;
}

const KEY = "diet.adapt.last";
/** Treeni- ja lepopäivän tavoitteet (#53): "0" = pois, muuten päällä. */
export const CYCLE_KEY = "diet.cycle";

/**
 * Tarkistaa kahden viikon välein, vastaako kaloritavoite todellista kulutusta, ja korjaa sen.
 * Palauttaa tehdyn muutoksen tai null.
 */
export async function runAdaptive(p: CompleteProfile, today: string): Promise<AdaptRecord | null> {
  if (p.adjustedOn && daysBetween(p.adjustedOn, today) < ADJUST_INTERVAL_DAYS) return null;
  const [weights, totals] = await Promise.all([listWeights(), dailyTotals(addDays(today, -EXPENDITURE_WINDOW), addDays(today, -1))]);
  const exp = estimateExpenditure(weights, new Map([...totals].map(([d, m]) => [d, m.kcal])), today);
  if (!exp) return null;
  const change = adaptiveChange(exp, p, today);
  // Tarkistettu: seuraava tarkistus kahden viikon päästä, vaikka muutosta ei tarvittu.
  await saveDietProfile({ ...p, kcalAdjust: change?.adjust ?? p.kcalAdjust, adjustedOn: today });
  if (!change) return null;
  const rec: AdaptRecord = {
    date: today,
    from: change.from,
    to: change.to,
    prevAdjust: p.kcalAdjust,
    tdee: exp.tdee,
    intake: exp.intake,
    trend: exp.trend,
    loggedDays: exp.loggedDays,
    closed: false,
    rejected: false,
  };
  await setSetting(KEY, JSON.stringify(rec));
  return rec;
}

/** Viimeisin muutos, jota käyttäjä ei ole vielä kuitannut. */
export async function pendingAdapt(): Promise<AdaptRecord | null> {
  const raw = await getSetting(KEY);
  if (!raw) return null;
  try {
    const rec = JSON.parse(raw) as AdaptRecord;
    return rec.closed ? null : rec;
  } catch {
    return null;
  }
}

export async function closeAdapt(rec: AdaptRecord): Promise<void> {
  await setSetting(KEY, JSON.stringify({ ...rec, closed: true }));
}

/** Hylkää muutoksen: palauttaa edellisen korjauksen. Seuraava tarkistus on silti kahden viikon päästä. */
export async function rejectAdapt(rec: AdaptRecord, p: CompleteProfile): Promise<void> {
  await saveDietProfile({ ...p, kcalAdjust: rec.prevAdjust, adjustedOn: rec.date });
  await setSetting(KEY, JSON.stringify({ ...rec, closed: true, rejected: true }));
}
