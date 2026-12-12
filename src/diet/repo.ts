/** Ruokavalion tietokantafunktiot: profiili, ateriapäiväkirja, omat elintarvikkeet ja paino. */
import { getDb } from "../db";
import { nowLocalTimestamp } from "../training/dates";
import { EMPTY_PROFILE, type DietGoal, type DietProfile, type DietStyle, type MealsPerDay, type Sex, type Slot } from "./calc";
import { FOODS, builtinFood, type Food, type Macros } from "./foods";
import { loadFineli } from "./fineli";
import type { WeightEntry } from "./weight";

// --- Profiili ---------------------------------------------------------------------

type ProfileRow = {
  sex: string | null;
  birth_year: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  activity: number | null;
  goal: string | null;
  diet_style: string | null;
  meals_per_day: number | null;
  protein_per_kg: number | null;
  fat_pct: number | null;
  kcal_adjust: number | null;
  kcal_adjusted_on: string | null;
};

const GOAL_VALUES: DietGoal[] = ["pudotus", "yllapito", "massa"];

export async function getDietProfile(): Promise<DietProfile> {
  const db = await getDb();
  const [r] = await db.select<ProfileRow[]>(
    `SELECT sex, birth_year, height_cm, weight_kg, activity, goal, diet_style, meals_per_day,
            protein_per_kg, fat_pct, kcal_adjust, kcal_adjusted_on
       FROM profile WHERE id = 1`,
  );
  if (!r) return { ...EMPTY_PROFILE };
  return {
    sex: r.sex === "mies" || r.sex === "nainen" ? (r.sex as Sex) : null,
    birthYear: r.birth_year,
    heightCm: r.height_cm,
    weightKg: r.weight_kg,
    activity: r.activity,
    goal: GOAL_VALUES.includes(r.goal as DietGoal) ? (r.goal as DietGoal) : null,
    style: r.diet_style === "kasvis" ? "kasvis" : ("kaikkiruokainen" as DietStyle),
    mealsPerDay: r.meals_per_day === 3 || r.meals_per_day === 4 || r.meals_per_day === 5 ? (r.meals_per_day as MealsPerDay) : null,
    proteinPerKg: r.protein_per_kg,
    fatPct: r.fat_pct,
    kcalAdjust: r.kcal_adjust ?? 0,
    adjustedOn: r.kcal_adjusted_on,
  };
}

export async function saveDietProfile(p: DietProfile): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO profile (id, sex, birth_year, height_cm, weight_kg, activity, goal, diet_style, meals_per_day,
                          protein_per_kg, fat_pct, kcal_adjust, kcal_adjusted_on)
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT(id) DO UPDATE SET
       sex = excluded.sex, birth_year = excluded.birth_year, height_cm = excluded.height_cm,
       weight_kg = excluded.weight_kg, activity = excluded.activity, goal = excluded.goal,
       diet_style = excluded.diet_style, meals_per_day = excluded.meals_per_day,
       protein_per_kg = excluded.protein_per_kg, fat_pct = excluded.fat_pct,
       kcal_adjust = excluded.kcal_adjust, kcal_adjusted_on = excluded.kcal_adjusted_on`,
    [
      p.sex,
      p.birthYear,
      p.heightCm,
      p.weightKg,
      p.activity,
      p.goal,
      p.style,
      p.mealsPerDay,
      p.proteinPerKg,
      p.fatPct,
      p.kcalAdjust,
      p.adjustedOn,
    ],
  );
}

/** Aktiivisen treeniohjelman viikkotreenit ja tavoite, joista ruokavalion oletukset päätellään. */
export async function trainingInfo(): Promise<{ daysPerWeek: number; goal: string | null } | null> {
  const db = await getDb();
  const [r] = await db.select<{ weekdays: string | null; goal: string | null }[]>(
    "SELECT weekdays, goal FROM programs WHERE is_active = 1 ORDER BY id DESC LIMIT 1",
  );
  if (!r) return null;
  return { daysPerWeek: (r.weekdays ?? "").split(",").filter(Boolean).length, goal: r.goal };
}

// --- Omat elintarvikkeet -------------------------------------------------------------

type FoodRow = {
  id: number;
  name: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  portion_g: number | null;
  portion_name: string | null;
};

const customKey = (id: number) => `oma:${id}`;

export async function listCustomFoods(): Promise<Food[]> {
  const db = await getDb();
  const rows = await db.select<FoodRow[]>(
    "SELECT id, name, kcal, protein_g, carbs_g, fat_g, portion_g, portion_name FROM foods ORDER BY name",
  );
  return rows.map((r) => ({
    key: customKey(r.id),
    name: r.name,
    category: "muut",
    kcal: r.kcal,
    protein: r.protein_g,
    carbs: r.carbs_g,
    fat: r.fat_g,
    portion: r.portion_g ? { g: r.portion_g, name: r.portion_name || "annos" } : undefined,
    veg: true,
    custom: true,
  }));
}

export interface NewFood {
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  portionG: number | null;
  portionName: string | null;
}

export async function addCustomFood(f: NewFood): Promise<string> {
  const db = await getDb();
  const res = await db.execute(
    "INSERT INTO foods (name, kcal, protein_g, carbs_g, fat_g, portion_g, portion_name) VALUES ($1, $2, $3, $4, $5, $6, $7)",
    [f.name, f.kcal, f.protein, f.carbs, f.fat, f.portionG, f.portionName],
  );
  return customKey(Number(res.lastInsertId));
}

/** Poistaa oman elintarvikkeen. Päiväkirjan kirjaukset säilyvät, koska ravintoarvot on tallennettu niihin. */
export async function deleteCustomFood(key: string): Promise<void> {
  const id = Number(key.replace("oma:", ""));
  await (await getDb()).execute("DELETE FROM foods WHERE id = $1", [id]);
}

/** Kaikki elintarvikkeet: omat, sisäänrakennetut ja Finelin aineisto (haussa tässä järjestyksessä). */
export async function allFoods(): Promise<Food[]> {
  const [custom, fineli] = await Promise.all([listCustomFoods(), loadFineli()]);
  return [...custom, ...FOODS, ...fineli.foods];
}

export function findFood(key: string, custom: Food[]): Food | undefined {
  return builtinFood(key) ?? custom.find((f) => f.key === key);
}

// --- Ateriapäiväkirja ---------------------------------------------------------------

export interface DiaryEntry extends Macros {
  id: number;
  date: string;
  slot: Slot | null;
  name: string;
  foodKey: string | null;
  grams: number | null;
  planMeal: string | null;
}

type MealRow = {
  id: number;
  eaten_on: string;
  slot: string | null;
  name: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  food_key: string | null;
  grams: number | null;
  plan_meal: string | null;
};

const toEntry = (r: MealRow): DiaryEntry => ({
  id: r.id,
  date: r.eaten_on,
  slot: (r.slot as Slot | null) ?? null,
  name: r.name,
  kcal: r.kcal,
  protein: r.protein_g,
  carbs: r.carbs_g,
  fat: r.fat_g,
  foodKey: r.food_key,
  grams: r.grams,
  planMeal: r.plan_meal,
});

export async function listDiary(date: string): Promise<DiaryEntry[]> {
  const db = await getDb();
  const rows = await db.select<MealRow[]>(
    `SELECT id, eaten_on, slot, name, kcal, protein_g, carbs_g, fat_g, food_key, grams, plan_meal
       FROM meals WHERE eaten_on = $1 ORDER BY id`,
    [date],
  );
  return rows.map(toEntry);
}

/** Päivittäiset summat aikaväliltä (viikkonäkymää ja tilastoja varten). */
export async function dailyTotals(from: string, to: string): Promise<Map<string, Macros>> {
  const db = await getDb();
  const rows = await db.select<{ d: string; kcal: number; p: number; c: number; f: number }[]>(
    `SELECT eaten_on AS d, SUM(kcal) AS kcal, SUM(protein_g) AS p, SUM(carbs_g) AS c, SUM(fat_g) AS f
       FROM meals WHERE eaten_on BETWEEN $1 AND $2 GROUP BY eaten_on`,
    [from, to],
  );
  return new Map(rows.map((r) => [r.d, { kcal: r.kcal, protein: r.p, carbs: r.c, fat: r.f }]));
}

export type NewEntry = Omit<DiaryEntry, "id">;

export async function addEntries(entries: NewEntry[]): Promise<void> {
  const db = await getDb();
  const now = nowLocalTimestamp();
  for (const e of entries)
    await db.execute(
      `INSERT INTO meals (eaten_on, slot, name, kcal, protein_g, carbs_g, fat_g, food_key, grams, plan_meal, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [e.date, e.slot, e.name, e.kcal, e.protein, e.carbs, e.fat, e.foodKey, e.grams, e.planMeal, now],
    );
}

export async function updateEntry(e: DiaryEntry): Promise<void> {
  await (await getDb()).execute(
    `UPDATE meals SET slot = $1, name = $2, kcal = $3, protein_g = $4, carbs_g = $5, fat_g = $6, grams = $7 WHERE id = $8`,
    [e.slot, e.name, e.kcal, e.protein, e.carbs, e.fat, e.grams, e.id],
  );
}

export async function deleteEntries(ids: number[]): Promise<void> {
  const db = await getDb();
  for (const id of ids) await db.execute("DELETE FROM meals WHERE id = $1", [id]);
}

// --- Ateriasuunnitelman vaihdot -------------------------------------------------------

export async function planChoices(from: string, to: string): Promise<Map<string, Partial<Record<Slot, string>>>> {
  const db = await getDb();
  const rows = await db.select<{ plan_date: string; slot: string; meal_key: string }[]>(
    "SELECT plan_date, slot, meal_key FROM meal_plan_choices WHERE plan_date BETWEEN $1 AND $2",
    [from, to],
  );
  const out = new Map<string, Partial<Record<Slot, string>>>();
  for (const r of rows) out.set(r.plan_date, { ...out.get(r.plan_date), [r.slot]: r.meal_key });
  return out;
}

export async function setPlanChoice(date: string, slot: Slot, mealKey: string): Promise<void> {
  await (await getDb()).execute(
    `INSERT INTO meal_plan_choices (plan_date, slot, meal_key) VALUES ($1, $2, $3)
     ON CONFLICT(plan_date, slot) DO UPDATE SET meal_key = excluded.meal_key`,
    [date, slot, mealKey],
  );
}

// --- Paino -------------------------------------------------------------------------

export async function listWeights(): Promise<WeightEntry[]> {
  const db = await getDb();
  const rows = await db.select<{ measured_on: string; weight_kg: number }[]>(
    "SELECT measured_on, weight_kg FROM body_weights ORDER BY measured_on",
  );
  return rows.map((r) => ({ date: r.measured_on, kg: r.weight_kg }));
}

/** Tallentaa punnituksen. Uusin punnitus päivittää profiilin painon, joten laskuri pysyy ajan tasalla. */
export async function saveWeight(date: string, kg: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO body_weights (measured_on, weight_kg) VALUES ($1, $2)
     ON CONFLICT(measured_on) DO UPDATE SET weight_kg = excluded.weight_kg`,
    [date, kg],
  );
  await syncProfileWeight();
}

export async function deleteWeight(date: string): Promise<void> {
  await (await getDb()).execute("DELETE FROM body_weights WHERE measured_on = $1", [date]);
  await syncProfileWeight();
}

async function syncProfileWeight() {
  const db = await getDb();
  const [latest] = await db.select<{ weight_kg: number }[]>("SELECT weight_kg FROM body_weights ORDER BY measured_on DESC LIMIT 1");
  if (latest)
    await db.execute(
      "INSERT INTO profile (id, weight_kg) VALUES (1, $1) ON CONFLICT(id) DO UPDATE SET weight_kg = excluded.weight_kg",
      [latest.weight_kg],
    );
}
