import { CATEGORY_LABELS, CATEGORY_ORDER, type Food } from "../diet/foods";
import { shoppingAmountLabel } from "../diet/planner";
import type { SharedList } from "./shareCode";

/** Muuttaa ruokavalion ostoslistan (`shoppingList()`) puhelimeen siirrettävään muotoon. */
export function toSharedList(week: string, list: { food: Food; grams: number }[]): SharedList {
  const used = CATEGORY_ORDER.filter((c) => list.some((x) => x.food.category === c));
  return {
    week,
    groups: used.map((c) => CATEGORY_LABELS[c]),
    items: list.map((x) => ({
      name: x.food.name,
      amount: shoppingAmountLabel(x.food, x.grams),
      group: used.indexOf(x.food.category),
      foodKey: x.food.key,
      grams: Math.round(x.grams),
    })),
  };
}
