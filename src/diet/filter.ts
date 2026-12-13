/**
 * Ruokarajoitukset ateriasuunnitelmaan: kalliit ruoat pois (#98) sekä allergeenit ja muut
 * poissuljetut ruoat (#99). Kielletty ruoka korvataan aterialla saman korvausryhmän ruoalla,
 * jonka makrojakauma on lähimpänä. Jos korvaajaa ei ole, ateriaa ei ehdoteta lainkaan.
 */
import { ALLERGENS, FOODS, builtinFood, type Allergen, type Food } from "./foods";
import type { MealDef, Swap } from "./meals";

export interface FoodFilter {
  avoidPricey: boolean;
  allergens: Allergen[];
  /** Yksittäiset poissuljetut elintarvikkeet (sovelluksen avaimet). */
  foods: string[];
}

export const NO_FILTER: FoodFilter = { avoidPricey: false, allergens: [], foods: [] };

/** Asetusavain (settings-taulu), johon rajoitukset tallennetaan JSONina. */
export const FILTER_KEY = "diet.filter";

/** Tallennettu asetus luettavaksi; tuntemattomat arvot ohitetaan, jotta vanha tai rikkinäinen arvo ei kaada näkymää. */
export function parseFilter(raw: string | null): FoodFilter {
  if (!raw) return NO_FILTER;
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof FoodFilter, unknown>>;
    const list = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : []);
    return {
      avoidPricey: v.avoidPricey === true,
      allergens: list(v.allergens).filter((a): a is Allergen => (ALLERGENS as string[]).includes(a)),
      foods: list(v.foods).filter((k) => !!builtinFood(k)),
    };
  } catch {
    return NO_FILTER;
  }
}

export const serializeFilter = (f: FoodFilter) => JSON.stringify(f);

export const isFilterActive = (f: FoodFilter) => f.avoidPricey || f.allergens.length > 0 || f.foods.length > 0;

/** Syy, miksi ruoka ei kelpaa, tai null jos kelpaa. */
export function excludedBy(food: Food, f: FoodFilter): "allergia" | "ruoka" | "hinta" | null {
  if (f.foods.includes(food.key)) return "ruoka";
  if (food.allergens?.some((a) => f.allergens.includes(a))) return "allergia";
  if (f.avoidPricey && food.pricey) return "hinta";
  return null;
}

/** Energiaosuudet proteiinista, hiilihydraateista ja rasvasta. */
function shares(x: Food): [number, number, number] {
  const total = x.protein * 4 + x.carbs * 4 + x.fat * 9 || 1;
  return [(x.protein * 4) / total, (x.carbs * 4) / total, (x.fat * 9) / total];
}

/**
 * Ero makrojakaumassa ja energiatiheydessä; pienempi on samankaltaisempi. Kappaletavara korvautuu
 * mieluiten kappaletavaralla (banaanin tilalle päärynä eikä viinirypäleitä).
 */
function distance(a: Food, b: Food): number {
  const [pa, ca, fa] = shares(a);
  const [pb, cb, fb] = shares(b);
  const macro = Math.abs(pa - pb) + Math.abs(ca - cb) + Math.abs(fa - fb);
  return macro + 0.2 * Math.abs(Math.log(a.kcal / b.kcal)) + (!!a.countable !== !!b.countable ? 0.15 : 0);
}

/** Ravintoarvoiltaan lähin sallittu korvaaja samasta korvausryhmästä, tai undefined. */
export function substituteFor(food: Food, f: FoodFilter): Food | undefined {
  return FOODS.filter((x) => x.key !== food.key && x.group === food.group && (!food.veg || x.veg) && !excludedBy(x, f))
    .map((x) => ({ x, d: distance(food, x) }))
    .sort((a, b) => a.d - b.d || a.x.key.localeCompare(b.x.key))[0]?.x;
}

/**
 * Korvaajan määrä mitoitetaan energian mukaan, mutta rajataan, ettei vähärasvainen korvaaja
 * kasva kohtuuttomaksi annokseksi. Päivän skaalaus korjaa loput kaloritavoitteeseen.
 */
const swapGrams = (from: Food, to: Food, g: number) => g * Math.min(1.5, Math.max(2 / 3, from.kcal / to.kcal));

/** Ateria rajoitusten mukaan muokattuna, tai null jos jollekin ruoalle ei löydy korvaajaa. Satsin resepti muokataan samoin. */
export function adaptMeal(meal: MealDef, f: FoodFilter): MealDef | null {
  const swaps: Swap[] = [];
  const subs = new Map<string, Food>();
  for (const [key] of [...meal.items, ...(meal.pot?.items ?? [])]) {
    const food = builtinFood(key)!;
    if (subs.has(key) || !excludedBy(food, f)) continue;
    const sub = substituteFor(food, f);
    if (!sub) return null;
    subs.set(key, sub);
    swaps.push({ from: key, to: sub.key });
  }
  if (!swaps.length) return meal;
  const adapt = (list: [string, number][]): [string, number][] => {
    const items = new Map<string, number>();
    for (const [key, g] of list) {
      const sub = subs.get(key);
      const use = sub?.key ?? key;
      // Korvaaja voi olla jo aterialla (esim. skyr → raejuusto), jolloin määrät yhdistetään.
      items.set(use, (items.get(use) ?? 0) + (sub ? swapGrams(builtinFood(key)!, sub, g) : g));
    }
    return [...items].map(([k, g]) => [k, Math.round(g)]);
  };
  return { ...meal, items: adapt(meal.items), pot: meal.pot && { ...meal.pot, items: adapt(meal.pot.items) }, swaps };
}

/** Korvausten kuvaus käyttäjälle, esim. "Banaani → Päärynä". */
export const swapLabels = (m: MealDef) => (m.swaps ?? []).map((s) => `${builtinFood(s.from)?.name ?? s.from} → ${builtinFood(s.to)?.name ?? s.to}`);
