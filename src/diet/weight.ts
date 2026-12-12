/** Painonseurannan laskenta: liukuva keskiarvo, trendi ja kaloritavoitteen automaattinen korjaus. */
import { addDays, daysBetween } from "../training/dates";
import { KCAL_PER_KG, TEMPLATES, calcTargets, type CompleteProfile } from "./calc";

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

// --- Mukautuva kaloritavoite (#52) ---------------------------------------------------

/** Päivä lasketaan kirjatuksi vasta tästä energiamäärästä: vajaa kirjaus vääristäisi keskiarvoa. */
export const MIN_LOGGED_KCAL = 800;
/** Kirjattuja päiviä tarvitaan vähintään näin monta arvion ikkunasta. */
export const MIN_LOGGED_DAYS = 10;
/** Ikkuna, josta todellinen kulutus lasketaan. */
export const EXPENDITURE_WINDOW = 28;

export interface Expenditure {
  /** Todellinen kulutus kcal/vrk. */
  tdee: number;
  /** Keskimääräinen syöty energia kirjatuilta päiviltä. */
  intake: number;
  /** Painon trendi kg/viikko. */
  trend: number;
  loggedDays: number;
}

/**
 * Todellinen kulutus painon trendistä ja syödyistä kaloreista: kulutus = syöty − muutos.
 * Tämän päivän kirjaus on yleensä kesken, joten ikkuna päättyy eiliseen. Päivät, joilta
 * ei ole kirjauksia (tai ne ovat selvästi vajaita), jätetään pois sekä keskiarvosta että
 * laskennasta; painon trendi lasketaan regressiolla, joten puuttuvat punnitukset eivät haittaa.
 */
export function estimateExpenditure(entries: WeightEntry[], kcalByDay: Map<string, number>, today: string): Expenditure | null {
  const to = addDays(today, -1);
  const from = addDays(to, -(EXPENDITURE_WINDOW - 1));
  const logged = [...kcalByDay].filter(([d, k]) => d >= from && d <= to && k >= MIN_LOGGED_KCAL);
  if (logged.length < MIN_LOGGED_DAYS) return null;
  const span = daysBetween(logged.map(([d]) => d).sort()[0], to);
  if (span < 13) return null;
  const trend = weeklyTrend(entries, to, EXPENDITURE_WINDOW);
  if (trend === null) return null;
  const intake = logged.reduce((a, [, k]) => a + k, 0) / logged.length;
  return { tdee: Math.round(intake - (trend * KCAL_PER_KG) / 7), intake: Math.round(intake), trend, loggedDays: logged.length };
}

export interface AdaptiveChange {
  from: number;
  to: number;
  /** Uusi korjaus profiiliin (kcalAdjust). */
  adjust: number;
  exp: Expenditure;
}

/** Korjausta ei rajata loputtomiin: kaavan ja todellisen kulutuksen ero on harvoin tätä suurempi. */
const MAX_ADAPT = 1000;

/**
 * Uusi kaloritavoite todellisesta kulutuksesta: tavoitteen ero (esim. −500 kcal) lasketaan
 * todellisesta kulutuksesta kaavan arvion sijaan. Palauttaa null, jos korjauksen väli ei ole
 * vielä kulunut tai muutos on alle 50 kcal.
 */
export function adaptiveChange(exp: Expenditure | null, p: CompleteProfile, today: string): AdaptiveChange | null {
  if (!exp) return null;
  if (p.adjustedOn && daysBetween(p.adjustedOn, today) < ADJUST_INTERVAL_DAYS) return null;
  const now = calcTargets(p);
  const wanted = exp.tdee + TEMPLATES[p.goal].delta(exp.tdee);
  const formula = now.tdee + now.goalDelta;
  const adjust = Math.max(-MAX_ADAPT, Math.min(MAX_ADAPT, Math.round((wanted - formula) / 10) * 10));
  const next = calcTargets({ ...p, kcalAdjust: adjust });
  if (Math.abs(next.kcal - now.kcal) < 50) return null;
  return { from: now.kcal, to: next.kcal, adjust, exp };
}
