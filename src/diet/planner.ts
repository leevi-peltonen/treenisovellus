/**
 * Ateriasuunnitelma: sovellus valitsee jokaiselle aterialle ruoan ateriapankista ja skaalaa
 * annokset niin, että päivä osuu kaloritavoitteeseen. Valinta riippuu päivämäärästä, joten
 * sama päivä näyttää aina samalta, mutta päivät vaihtelevat.
 */
import { RHYTHMS, type DietStyle, type MealsPerDay, type Slot, type Targets } from "./calc";
import { CATEGORY_ORDER, builtinFood, macrosFor, sumMacros, type Food, type Macros } from "./foods";
import { MEALS, type MealDef } from "./meals";
import { NO_FILTER, adaptMeal, serializeFilter, type FoodFilter } from "./filter";
import { addDays, daysBetween } from "../training/dates";

const EPOCH_MONDAY = "2024-01-01";

export interface PlannedItem extends Macros {
  food: Food;
  grams: number;
}

export interface PlannedMeal {
  slot: Slot;
  /** Aterian kaloritavoite. */
  target: number;
  meal: MealDef;
  items: PlannedItem[];
  totals: Macros;
  /** Käyttäjä vaihtoi aterian itse. */
  chosen: boolean;
}

export interface DayPlan {
  date: string;
  meals: PlannedMeal[];
  totals: Macros;
}

const foodOf = (key: string): Food => {
  const f = builtinFood(key);
  if (!f) throw new Error(`Tuntematon elintarvike ateriapankissa: ${key}`);
  return f;
};

export const mealIsVeg = (m: MealDef) => m.items.every(([k]) => foodOf(k).veg);

/** Aterian ravintoarvot perusannoksella. */
export const baseMacros = (m: MealDef): Macros => sumMacros(m.items.map(([k, g]) => macrosFor(foodOf(k), g)));

/** Ateriapankki ruokarajoitusten mukaan muokattuna. Välimuisti, koska suunnitelma kysyy pankkia jokaiselle aterialle. */
let bankCache: { key: string; meals: MealDef[]; byKey: Map<string, MealDef> } | null = null;
function mealBank(filter: FoodFilter) {
  const key = serializeFilter(filter);
  if (bankCache?.key !== key) {
    const meals = MEALS.map((m) => adaptMeal(m, filter)).filter((m): m is MealDef => !!m);
    bankCache = { key, meals, byKey: new Map(meals.map((m) => [m.key, m])) };
  }
  return bankCache;
}

/** Ateria ruokarajoitusten mukaan muokattuna, tai undefined jos sitä ei voi syödä rajoitusten takia. */
export const plannedMealByKey = (key: string, filter: FoodFilter = NO_FILTER) => mealBank(filter).byKey.get(key);

/** Rajoitusten vaikutus ateriapankkiin: montako ateriaa muokattiin ja mitkä jäivät pois. */
export function filterEffect(filter: FoodFilter, style: DietStyle): { swapped: number; dropped: MealDef[] } {
  const bank = mealBank(filter);
  const own = MEALS.filter((m) => style !== "kasvis" || mealIsVeg(m));
  return {
    swapped: bank.meals.filter((m) => m.swaps && (style !== "kasvis" || mealIsVeg(m))).length,
    dropped: own.filter((m) => !bank.byKey.has(m.key)),
  };
}

/** Ateriat, jotka sopivat aterialle, ruokavalioon ja ruokarajoituksiin, aakkosjärjestyksessä. */
export function candidatesFor(slot: Slot, style: DietStyle, filter: FoodFilter = NO_FILTER): MealDef[] {
  return mealBank(filter)
    .meals.filter((m) => m.slots.includes(slot) && (style !== "kasvis" || mealIsVeg(m)))
    .sort((a, b) => a.name.localeCompare(b.name, "fi"));
}

/** FNV-1a ja loppusekoitus (murmur3 fmix): pelkän FNV:n alimmat bitit vaihtelevat liian vähän. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Proteiiniosuudeltaan tavoitetta lähimmät viisi ateriaa niistä, jotka skaalautuvat aterian kaloritavoitteeseen. */
function shortlist(slot: Slot, style: DietStyle, filter: FoodFilter, proteinShare: number, targetKcal: number): MealDef[] {
  const all = candidatesFor(slot, style, filter);
  const fits = all.filter((m) => {
    const k = baseMacros(m).kcal;
    return k * MAX_SCALE >= targetKcal * 0.95 && k * MIN_SCALE <= targetKcal * 1.05;
  });
  return (fits.length >= 3 ? fits : all)
    .map((m) => {
      const b = baseMacros(m);
      return { m, d: Math.abs((b.protein * 4) / b.kcal - proteinShare) };
    })
    .sort((a, b) => a.d - b.d || a.m.key.localeCompare(b.m.key))
    .slice(0, 5)
    .map((x) => x.m);
}

/**
 * Valitsee päivän ateriat lyhytlistoilta päivämäärän mukaan. Edellisen päivän ateriat jätetään
 * pois (ketju alkaa viikon maanantaista), joten sama ruoka ei toistu peräkkäisinä päivinä.
 */
function chooseMeals(
  date: string,
  mealsPerDay: MealsPerDay,
  style: DietStyle,
  filter: FoodFilter,
  targets: Pick<Targets, "kcal" | "protein">,
  choices: Partial<Record<Slot, string>>,
): { meal: MealDef; chosen: boolean }[] {
  const proteinShare = targets.kcal > 0 ? (targets.protein * 4) / targets.kcal : 0.25;
  const weekday = ((daysBetween(EPOCH_MONDAY, date) % 7) + 7) % 7;
  const yesterday = weekday > 0 ? new Set(chooseMeals(addDays(date, -1), mealsPerDay, style, filter, targets, {}).map((x) => x.meal.key)) : new Set<string>();
  const used = new Set<string>();
  return RHYTHMS[mealsPerDay].map(({ slot, share }) => {
    // Rajoitusten takia pois jäänyt oma valinta ei kelpaa, jolloin sovellus valitsee aterian itse.
    const own = choices[slot] ? plannedMealByKey(choices[slot]!, filter) : undefined;
    const valid = own && own.slots.includes(slot) && (style !== "kasvis" || mealIsVeg(own)) ? own : undefined;
    let meal = valid;
    if (!meal) {
      const top = shortlist(slot, style, filter, proteinShare, targets.kcal * share);
      const notUsed = top.filter((m) => !used.has(m.key));
      const fresh = notUsed.filter((m) => !yesterday.has(m.key));
      const options = fresh.length ? fresh : notUsed.length ? notUsed : top;
      meal = options[hash(`${date}:${slot}`) % options.length];
    }
    used.add(meal.key);
    return { meal, chosen: !!valid };
  });
}

/** Pyöristää määrän järkeväksi: kappaletavara kokonaisiksi kappaleiksi, muut 1, 5 tai 10 g tarkkuudella. */
export function roundGrams(food: Food, g: number): number {
  if (food.countable && food.portion) return Math.max(1, Math.round(g / food.portion.g)) * food.portion.g;
  if (g < 20) return Math.max(1, Math.round(g));
  if (g < 100) return Math.round(g / 5) * 5;
  return Math.round(g / 10) * 10;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const MIN_SCALE = 0.5;
const MAX_SCALE = 2.2;
/** Ateriaa säädetään päivän korjauksessa, jos tästä osuudesta energiaa voi säätää grammoittain. */
const FLEX_MIN = 0.3;

function scaleMeal(meal: MealDef, factor: number): PlannedItem[] {
  return meal.items.map(([k, g]) => {
    const food = foodOf(k);
    const grams = roundGrams(food, g * factor);
    return { food, grams, ...macrosFor(food, grams) };
  });
}

/** Osuus aterian energiasta, jota voi säätää grammoittain (ei kappaletavaraa). */
function flexibleShare(m: PlannedMeal): number {
  const flex = m.items.filter((it) => !it.food.countable).reduce((s, it) => s + it.kcal, 0);
  return m.totals.kcal > 0 ? flex / m.totals.kcal : 0;
}

/**
 * Päivän ateriasuunnitelma. `choices` sisältää käyttäjän vaihtamat ateriat (ateria → aterian avain)
 * ja `filter` ruokarajoitukset, joiden mukaan kielletyt ruoat korvataan.
 */
export function planDay(
  date: string,
  targets: Pick<Targets, "kcal" | "protein">,
  mealsPerDay: MealsPerDay,
  style: DietStyle,
  choices: Partial<Record<Slot, string>> = {},
  filter: FoodFilter = NO_FILTER,
): DayPlan {
  const chosen = chooseMeals(date, mealsPerDay, style, filter, targets, choices);
  const picked = RHYTHMS[mealsPerDay].map(({ slot, share }, i) => {
    const { meal } = chosen[i];
    const target = targets.kcal * share;
    return { slot, target, meal, chosen: chosen[i].chosen, factor: clamp(target / baseMacros(meal).kcal, MIN_SCALE, MAX_SCALE) };
  });

  // Pyöristykset (esim. kokonaiset kananmunat) ja skaalauksen rajat heittävät summaa. Erotus
  // jaetaan aterioille, joiden annosta voi säätää grammoittain.
  let best: PlannedMeal[] = [];
  let bestDiff = Infinity;
  for (let round = 0; round < 8; round++) {
    const meals = picked.map((p) => {
      const items = scaleMeal(p.meal, p.factor);
      return { slot: p.slot, target: p.target, meal: p.meal, items, totals: sumMacros(items), chosen: p.chosen };
    });
    const diff = targets.kcal - sumMacros(meals.map((m) => m.totals)).kcal;
    if (Math.abs(diff) < bestDiff) {
      best = meals;
      bestDiff = Math.abs(diff);
    }
    if (Math.abs(diff) < targets.kcal * 0.02) break;
    // Vain grammoittain säädettävä osa muuttuu, joten korjaus mitoitetaan sen mukaan.
    const flexIdx = meals.map((m, i) => (flexibleShare(m) >= FLEX_MIN ? i : -1)).filter((i) => i >= 0);
    const flexKcal = flexIdx.reduce((sum, i) => sum + meals[i].totals.kcal * flexibleShare(meals[i]), 0);
    if (flexKcal <= 0) break;
    for (const i of flexIdx) picked[i].factor = clamp(picked[i].factor * (1 + diff / flexKcal), MIN_SCALE, MAX_SCALE);
  }
  const meals = best;
  return { date, meals, totals: sumMacros(meals.map((m) => m.totals)) };
}

/** Ostoslista suunnitelmista: elintarvikkeet yhteenlaskettuina, ryhmittäin. */
export function shoppingList(plans: DayPlan[]): { food: Food; grams: number }[] {
  const totals = new Map<string, { food: Food; grams: number }>();
  for (const p of plans)
    for (const m of p.meals)
      for (const it of m.items) {
        const cur = totals.get(it.food.key) ?? { food: it.food, grams: 0 };
        cur.grams += it.grams;
        totals.set(it.food.key, cur);
      }
  return [...totals.values()].sort(
    (a, b) => CATEGORY_ORDER.indexOf(a.food.category) - CATEGORY_ORDER.indexOf(b.food.category) || a.food.name.localeCompare(b.food.name, "fi"),
  );
}

/** Määrä luettavassa muodossa, esim. "2 kpl (120 g)" tai "350 g". */
export function amountLabel(food: Pick<Food, "countable" | "portion">, grams: number): string {
  const g = grams >= 1000 ? `${(grams / 1000).toLocaleString("fi-FI", { maximumFractionDigits: 1 })} kg` : `${Math.round(grams)} g`;
  if (food.countable && food.portion) {
    const n = Math.round((grams / food.portion.g) * 10) / 10;
    return `${n.toLocaleString("fi-FI")} kpl (${g})`;
  }
  return g;
}
