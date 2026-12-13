/**
 * Syödyt ateriat vähentävät kotivarastoa (#130). Vähennys tehdään vain suunnitelman
 * aterioista, koska niiden ainekset ja määrät tunnetaan. Satsiruoan kokkauskerta vähentää
 * koko satsin ainekset ja tähde ei mitään, samoin kuin ostoslistassa (`m.shop ?? m.items`).
 */
import type { Slot } from "../diet/calc";
import type { PlannedMeal } from "../diet/planner";
import { listDiary, type DiaryEntry } from "../diet/repo";
import { recordStock } from "../sync/desktop";
import { currentStock, opsWithRef } from "./repo";
import { cancelledIds, type StockOp } from "./stock";

/** Kirjatun suunnitelman aterian tunniste varastotapahtumissa. */
export const mealRef = (date: string, slot: Slot | null, mealKey: string) => `ateria:${date}:${slot ?? "-"}:${mealKey}`;

type Draft = Omit<StockOp, "id" | "at" | "device">;

/**
 * Aterian varastovähennykset. Vain ruoat, joita on varastossa, jotta pilveen ei kerry
 * tapahtumia mausteista ja muista, joita ei seurata.
 */
export function consumeOps(date: string, m: PlannedMeal, stock: Map<string, number>): Draft[] {
  const ref = mealRef(date, m.slot, m.meal.key);
  const grams = new Map<string, number>();
  for (const it of m.shop ?? m.items) grams.set(it.food.key, (grams.get(it.food.key) ?? 0) + it.grams);
  return [...grams]
    .filter(([key, g]) => g > 0 && (stock.get(key) ?? 0) > 0)
    .map(([foodKey, g]) => ({ foodKey, grams: Math.round(g), kind: "syoty" as const, ref }));
}

/** Vähentää syödyiksi kirjattujen suunnitelman aterioiden ainekset varastosta. */
export async function consumeMeals(date: string, meals: PlannedMeal[]): Promise<void> {
  const stock = await currentStock();
  const drafts: Draft[] = [];
  for (const m of meals) {
    // Sama ateria kirjataan joskus kahdesti; varasto vähennetään vain kerran.
    if (await activeOps(mealRef(date, m.slot, m.meal.key)).then((ops) => ops.length > 0)) continue;
    drafts.push(...consumeOps(date, m, stock));
  }
  await recordStock(drafts);
}

async function activeOps(ref: string): Promise<StockOp[]> {
  const ops = await opsWithRef(ref);
  const cancelled = cancelledIds(await opsWithRefs(ops.map((o) => o.id)));
  return ops.filter((o) => o.kind === "syoty" && !cancelled.has(o.id));
}

async function opsWithRefs(ids: string[]): Promise<StockOp[]> {
  return (await Promise.all(ids.map(opsWithRef))).flat();
}

/**
 * Kun suunnitelman aterian kirjaukset poistetaan, sen vähennykset perutaan. Perutaan vasta,
 * kun aterian viimeinenkin rivi on poistettu.
 */
export async function restoreDeleted(deleted: DiaryEntry[]): Promise<void> {
  const meals = new Map<string, DiaryEntry>();
  for (const e of deleted) if (e.planMeal) meals.set(mealRef(e.date, e.slot, e.planMeal), e);
  if (meals.size === 0) return;
  const drafts: Draft[] = [];
  for (const [ref, e] of meals) {
    const left = (await listDiary(e.date)).some((x) => x.planMeal === e.planMeal && x.slot === e.slot);
    if (left) continue;
    for (const o of await activeOps(ref)) drafts.push({ foodKey: o.foodKey, grams: 0, kind: "peru", ref: o.id });
  }
  await recordStock(drafts);
}
