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

/** Ateria rajoitusten mukaan muokattuna, tai null jos jollekin ruoalle ei löydy korvaajaa. */
export function adaptMeal(meal: MealDef, f: FoodFilter): MealDef | null {
  const items = new Map<string, number>();
  const swaps: Swap[] = [];
  for (const [key, g] of meal.items) {
    const food = builtinFood(key)!;
    let use = food;
    let grams = g;
    if (excludedBy(food, f)) {
      const sub = substituteFor(food, f);
      if (!sub) return null;
      swaps.push({ from: key, to: sub.key });
      use = sub;
      grams = swapGrams(food, sub, g);
    }
    // Korvaaja voi olla jo aterialla (esim. skyr → raejuusto), jolloin määrät yhdistetään.
    items.set(use.key, (items.get(use.key) ?? 0) + grams);
  }
  return swaps.length ? { ...meal, items: [...items].map(([k, g]) => [k, Math.round(g)]), swaps } : meal;
}

/** Korvausten kuvaus käyttäjälle, esim. "Banaani → Päärynä". */
export const swapLabels = (m: MealDef) => (m.swaps ?? []).map((s) => `${builtinFood(s.from)?.name ?? s.from} → ${builtinFood(s.to)?.name ?? s.to}`);
