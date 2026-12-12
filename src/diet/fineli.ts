/**
 * Finelin (THL) elintarvikeaineisto sovelluksen muodossa. Aineisto tuotetaan skriptillä
 * `scripts/fineli.mjs` tiedostoon `src/data/fineli.json` ja ladataan vasta tarvittaessa,
 * jotta sovelluksen käynnistys ei hidastu.
 */
import { CATEGORY_ORDER, type Food } from "./foods";

/** Per 100 g: id, nimi, kcal, proteiini, hiilihydraatit, rasva, ryhmä, kasvis, [annos g, kappaletavara]. */
type Row = (string | number)[];

export interface FineliData {
  source: string;
  license: string;
  categories: string[];
  foods: Row[];
}

export const FINELI_PREFIX = "fineli:";

/** Muuntaa aineiston rivit elintarvikkeiksi. Avain on `fineli:<Finelin id>`, joten se pysyy samana päivityksissä. */
export function fineliFoods(data: FineliData): Food[] {
  return data.foods.map((r) => {
    const [id, name, kcal, protein, carbs, fat, cat, veg, portionG, countable] = r;
    const food: Food = {
      key: `${FINELI_PREFIX}${id}`,
      name: String(name),
      category: CATEGORY_ORDER.find((c) => c === data.categories[Number(cat)]) ?? "muut",
      kcal: Number(kcal),
      protein: Number(protein),
      carbs: Number(carbs),
      fat: Number(fat),
      veg: veg === 1,
      source: "fineli",
    };
    if (portionG) {
      food.portion = { g: Number(portionG), name: countable === 1 ? "kpl" : "annos" };
      food.countable = countable === 1;
    }
    return food;
  });
}

let cache: Promise<{ foods: Food[]; source: string; license: string }> | null = null;

/** Lataa Finelin elintarvikkeet (kerran per käynnistys). */
export function loadFineli(): Promise<{ foods: Food[]; source: string; license: string }> {
  cache ??= import("../data/fineli.json").then((m) => {
    const data = m.default as FineliData;
    return { foods: fineliFoods(data), source: data.source, license: data.license };
  });
  return cache;
}
