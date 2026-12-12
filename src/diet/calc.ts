/**
 * Kalori- ja makrolaskuri sekä ruokavaliopohjat. Puhdasta logiikkaa ilman tietokantaa.
 * Perusaineenvaihdunta Mifflin–St Jeor -kaavalla, kokonaiskulutus aktiivisuuskertoimella.
 */

import type { Goal } from "../training/generator";

export const SEXES = ["mies", "nainen"] as const;
export type Sex = (typeof SEXES)[number];
export const SEX_LABELS: Record<Sex, string> = { mies: "Mies", nainen: "Nainen" };
export type DietGoal = "pudotus" | "yllapito" | "massa";
export type DietStyle = "kaikkiruokainen" | "kasvis";
export const MEALS_PER_DAY = [3, 4, 5] as const;
export type MealsPerDay = (typeof MEALS_PER_DAY)[number];
export type Slot = "aamupala" | "lounas" | "valipala" | "paivallinen" | "iltapala";

export const DIET_GOALS: DietGoal[] = ["pudotus", "yllapito", "massa"];
export const DIET_STYLES: DietStyle[] = ["kaikkiruokainen", "kasvis"];
export const STYLE_LABELS: Record<DietStyle, string> = { kaikkiruokainen: "Kaikkiruokainen", kasvis: "Kasvis (maito ja munat)" };

export const SLOTS: Slot[] = ["aamupala", "lounas", "valipala", "paivallinen", "iltapala"];
export const SLOT_LABELS: Record<Slot, string> = {
  aamupala: "Aamupala",
  lounas: "Lounas",
  valipala: "Välipala",
  paivallinen: "Päivällinen",
  iltapala: "Iltapala",
};

/** Energiamäärä, joka vastaa noin kilon muutosta kehon painossa. */
export const KCAL_PER_KG = 7700;

export const ACTIVITY_LEVELS = [
  { factor: 1.2, label: "Vähäinen", text: "Istumatyö, ei juuri liikuntaa" },
  { factor: 1.375, label: "Kevyt", text: "1–3 treeniä viikossa" },
  { factor: 1.55, label: "Kohtalainen", text: "4–5 treeniä viikossa tai liikkuva työ" },
  { factor: 1.725, label: "Kova", text: "6–7 treeniä viikossa" },
  { factor: 1.9, label: "Erittäin kova", text: "Raskas fyysinen työ ja treeni" },
] as const;

export const activityLabel = (factor: number) =>
  ACTIVITY_LEVELS.reduce((best, a) => (Math.abs(a.factor - factor) < Math.abs(best.factor - factor) ? a : best)).label;

/** Ruokavaliopohja: kaloriero, makrot ja ateriarytmi tavoitteen mukaan. */
export interface DietTemplate {
  goal: DietGoal;
  label: string;
  text: string;
  proteinPerKg: number;
  fatPct: number;
  meals: MealsPerDay;
  /** Kaloriero kokonaiskulutukseen. */
  delta: (tdee: number) => number;
}

const round = (v: number, step: number) => Math.round(v / step) * step;

export const TEMPLATES: Record<DietGoal, DietTemplate> = {
  pudotus: {
    goal: "pudotus",
    label: "Rasvanpudotus",
    text: "Noin 500 kcal alle kulutuksen, runsaasti proteiinia lihasten säilyttämiseksi. Neljä täyttävää ateriaa.",
    proteinPerKg: 2.0,
    fatPct: 25,
    meals: 4,
    delta: (tdee) => -Math.min(500, round(tdee * 0.2, 50)),
  },
  yllapito: {
    goal: "yllapito",
    label: "Ylläpito",
    text: "Syödään kulutuksen verran. Tasainen ateriarytmi ja riittävästi proteiinia treenistä palautumiseen.",
    proteinPerKg: 1.6,
    fatPct: 30,
    meals: 4,
    delta: () => 0,
  },
  massa: {
    goal: "massa",
    label: "Lihasmassan kasvatus",
    text: "Maltillinen 300 kcal ylijäämä, jotta paino nousee lihaksina eikä rasvana. Viisi ateriaa helpottaa syömistä.",
    proteinPerKg: 1.8,
    fatPct: 25,
    meals: 5,
    delta: () => 300,
  },
};

/** Ateriarytmi: osuus päivän energiasta aterioittain. */
export const RHYTHMS: Record<MealsPerDay, { slot: Slot; share: number }[]> = {
  3: [
    { slot: "aamupala", share: 0.3 },
    { slot: "lounas", share: 0.35 },
    { slot: "paivallinen", share: 0.35 },
  ],
  4: [
    { slot: "aamupala", share: 0.25 },
    { slot: "lounas", share: 0.3 },
    { slot: "valipala", share: 0.15 },
    { slot: "paivallinen", share: 0.3 },
  ],
  5: [
    { slot: "aamupala", share: 0.22 },
    { slot: "lounas", share: 0.28 },
    { slot: "valipala", share: 0.12 },
    { slot: "paivallinen", share: 0.26 },
    { slot: "iltapala", share: 0.12 },
  ],
};

export interface DietProfile {
  sex: Sex | null;
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
  activity: number | null;
  goal: DietGoal | null;
  style: DietStyle;
  mealsPerDay: MealsPerDay | null;
  proteinPerKg: number | null;
  fatPct: number | null;
  kcalAdjust: number;
  adjustedOn: string | null;
}

export type CompleteProfile = DietProfile & {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activity: number;
  goal: DietGoal;
};

export const EMPTY_PROFILE: DietProfile = {
  sex: null,
  birthYear: null,
  heightCm: null,
  weightKg: null,
  activity: null,
  goal: null,
  style: "kaikkiruokainen",
  mealsPerDay: null,
  proteinPerKg: null,
  fatPct: null,
  kcalAdjust: 0,
  adjustedOn: null,
};

/** Onko profiilissa kaikki laskuriin tarvittava? */
export function isComplete(p: DietProfile): p is CompleteProfile {
  return !!(p.sex && p.birthYear && p.heightCm && p.weightKg && p.activity && p.goal);
}

/** Perusaineenvaihdunta (kcal/vrk), Mifflin–St Jeor. */
export function bmr(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "mies" ? 5 : -161);
}

export const mealsPerDayOf = (p: DietProfile): MealsPerDay => p.mealsPerDay ?? TEMPLATES[p.goal ?? "yllapito"].meals;

export interface Targets {
  bmr: number;
  tdee: number;
  goalDelta: number;
  adjust: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  proteinPerKg: number;
  fatPct: number;
  /** Tavoiteltu painon muutos kg/viikko. */
  rate: number;
  /** Kalorit nostettiin turvalliseen minimiin. */
  minApplied: boolean;
}

export const MIN_KCAL: Record<Sex, number> = { mies: 1500, nainen: 1200 };

/** Päivän energia- ja makrotavoitteet profiilista. */
export function calcTargets(p: CompleteProfile, year = new Date().getFullYear()): Targets {
  const t = TEMPLATES[p.goal];
  const base = bmr(p.sex, p.weightKg, p.heightCm, year - p.birthYear);
  const tdee = base * p.activity;
  const goalDelta = t.delta(tdee);
  let kcal = round(tdee + goalDelta + p.kcalAdjust, 10);
  const minApplied = kcal < MIN_KCAL[p.sex];
  if (minApplied) kcal = MIN_KCAL[p.sex];

  const proteinPerKg = p.proteinPerKg ?? t.proteinPerKg;
  const fatPct = p.fatPct ?? t.fatPct;
  const protein = Math.round(proteinPerKg * p.weightKg);
  // Rasvaa vähintään 0,6 g/kg hormonitoiminnan takia, vaikka prosentti olisi pieni.
  const fat = Math.max(Math.round((kcal * fatPct) / 100 / 9), Math.round(0.6 * p.weightKg));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return {
    bmr: Math.round(base),
    tdee: Math.round(tdee),
    goalDelta,
    adjust: p.kcalAdjust,
    kcal,
    protein,
    carbs,
    fat,
    proteinPerKg,
    fatPct,
    rate: Math.round(((goalDelta + p.kcalAdjust) * 7) / KCAL_PER_KG / 0.05) * 0.05,
    minApplied,
  };
}

/** Aktiivisuustaso treeniohjelman viikkotreenien määrästä. */
export function suggestActivity(trainingDaysPerWeek: number): number {
  if (trainingDaysPerWeek <= 0) return 1.2;
  if (trainingDaysPerWeek <= 3) return 1.375;
  if (trainingDaysPerWeek <= 5) return 1.55;
  return 1.725;
}

export const bmiOf = (weightKg: number, heightCm: number) => weightKg / (heightCm / 100) ** 2;

/**
 * Ruokavalion tavoite treeniohjelman tavoitteesta. Selvästi ylipainoiselle ehdotetaan pudotusta,
 * koska se tukee kaikkia treenitavoitteita.
 */
export function suggestGoal(trainingGoal: Goal | null, bmi: number | null): DietGoal {
  if (bmi !== null && bmi >= 27) return "pudotus";
  if (trainingGoal === "lihasmassa") return bmi !== null && bmi >= 25 ? "yllapito" : "massa";
  return "yllapito";
}

/** Treenipäivän lisäenergia osuutena päivän tavoitteesta (#53). */
export const CYCLE_SHARE = 0.1;

/**
 * Treeni- ja lepopäivän tavoitteet (#53): treenipäivänä noin 10 % enemmän energiaa ja
 * lepopäivinä vastaavasti vähemmän, niin että viikon kokonaismäärä pysyy samana. Ero tehdään
 * hiilihydraateilla; proteiini ja rasva pysyvät samoina. Turvallista minimiä ei aliteta.
 */
export function cycleTargets(t: Targets, training: boolean, trainingDays: number, minKcal = 0): Targets {
  if (trainingDays <= 0 || trainingDays >= 7 || t.minApplied) return t;
  const up = round(t.kcal * CYCLE_SHARE, 10);
  let down = round((up * trainingDays) / (7 - trainingDays), 10);
  // Lepopäivä ei saa pudota minimin alle eikä hiilihydraatteja saa loppua kesken
  down = Math.min(down, Math.max(0, t.kcal - minKcal), Math.max(0, (t.carbs - 50) * 4));
  const delta = training ? Math.round((down * (7 - trainingDays)) / trainingDays / 10) * 10 : -down;
  const carbs = t.carbs + Math.round(delta / 4);
  return { ...t, kcal: t.kcal + delta, carbs };
}
