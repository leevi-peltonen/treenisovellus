import { describe, expect, it } from "vitest";
import { builtinFood, type Food } from "../diet/foods";
import type { PlannedMeal } from "../diet/planner";
import { consumeOps, mealRef } from "./consume";
import { stockLabel, stockLevels, subtractStock, type StockOp } from "./stock";

const food = (key: string): Food => builtinFood(key)!;
const op = (id: string, at: string, foodKey: string, grams: number, kind: StockOp["kind"], ref?: string): StockOp => ({
  id,
  at,
  device: "kone",
  foodKey,
  grams,
  kind,
  ref,
});

describe("kotivaraston saldo", () => {
  it("laskee ostot, syödyt, asetukset ja perutut", () => {
    const levels = stockLevels([
      op("a", "2026-12-01T10:00:00Z", "pasta", 1000, "osto"),
      op("b", "2026-12-02T10:00:00Z", "pasta", 300, "syoty"),
      op("c", "2026-12-03T10:00:00Z", "riisi", 2500, "koti"),
      op("d", "2026-12-04T10:00:00Z", "riisi", 0, "peru", "c"),
      op("e", "2026-12-05T10:00:00Z", "peruna", 500, "asetus"),
    ]);
    expect(Object.fromEntries(levels)).toEqual({ pasta: 700, peruna: 500 });
  });

  it("ei mene alle nollan, joten myöhempi osto näkyy kokonaan", () => {
    const levels = stockLevels([op("a", "2026-12-01T10:00:00Z", "pasta", 500, "syoty"), op("b", "2026-12-02T10:00:00Z", "pasta", 1000, "osto")]);
    expect(levels.get("pasta")).toBe(1000);
  });
});

describe("ostoslista miinus varasto", () => {
  it("siirtää kotoa löytyvät omaan ryhmään ja vähentää osittaiset", () => {
    const list = [
      { food: food("pasta"), grams: 1000 },
      { food: food("riisi"), grams: 3000 },
      { food: food("peruna"), grams: 800 },
    ];
    const { buy, atHome } = subtractStock(
      list,
      new Map([
        ["pasta", 950],
        ["riisi", 1000],
      ]),
    );
    // 50 g vajaus on alle 10 % pakkauksesta, joten pastaa ei tarvitse ostaa.
    expect(atHome.map((x) => x.food.key)).toEqual(["pasta"]);
    expect(buy.map((x) => [x.food.key, x.grams, x.have])).toEqual([
      ["riisi", 2000, 1000],
      ["peruna", 800, 0],
    ]);
  });

  it("näyttää varaston pakkauksina", () => {
    expect(stockLabel(food("pasta"), 1500)).toBe("1,5 × pussi 400 g");
  });
});

describe("syödyt ateriat", () => {
  const item = (key: string, grams: number) => ({ food: food(key), grams, kcal: 0, protein: 0, carbs: 0, fat: 0 });
  const meal = (p: Partial<PlannedMeal>) => ({ slot: "paivallinen", meal: { key: "jauhelihapasta" }, items: [], ...p }) as unknown as PlannedMeal;

  it("vähentää vain varastossa olevat ruoat", () => {
    const m = meal({ items: [item("pasta", 250), item("riisi", 100)] });
    expect(consumeOps("2026-12-14", m, new Map([["pasta", 1000]]))).toEqual([
      { foodKey: "pasta", grams: 250, kind: "syoty", ref: mealRef("2026-12-14", "paivallinen", "jauhelihapasta") },
    ]);
  });

  it("satsin kokkauskerta vähentää koko satsin, tähde ei mitään", () => {
    const stock = new Map([["pasta", 2000]]);
    const cook = meal({ items: [item("pasta", 250)], shop: [item("pasta", 1000)] });
    const leftover = meal({ items: [item("pasta", 250)], shop: [] });
    expect(consumeOps("2026-12-14", cook, stock).map((o) => o.grams)).toEqual([1000]);
    expect(consumeOps("2026-12-15", leftover, stock)).toEqual([]);
  });
});
