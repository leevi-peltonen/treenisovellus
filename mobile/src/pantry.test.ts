import { describe, expect, it } from "vitest";
import type { SharedList } from "../../src/shopping/shareCode";
import type { StockOp } from "../../src/stock/stock";
import { HOME_GROUP, homeSince, shownItems } from "./pantry";
import { mergeImport } from "./store";

const list: SharedList = {
  week: "2026-12-14",
  groups: ["Viljat", HOME_GROUP],
  items: [
    { name: "Pasta, keitetty", amount: "2 × pussi 400 g", group: 0, foodKey: "pasta", grams: 1900 },
    { name: "Riisi, keitetty", amount: "1 × pussi 1 kg", group: 0, foodKey: "riisi", grams: 2000 },
    { name: "Peruna, keitetty", amount: "kotona 1 × pussi 1 kg", group: 1, foodKey: "peruna", grams: 0 },
  ],
};
const op = (id: string, at: string, foodKey: string, grams: number, kind: StockOp["kind"] = "koti", ref?: string): StockOp => ({
  id,
  at,
  device: "puhelin",
  foodKey,
  grams,
  kind,
  ref,
});

describe("kotivarasto puhelimessa", () => {
  const week = mergeImport(undefined, list, "2026-12-14T10:00:00Z");

  it("koneen Kotona jo -rivit ovat kotona, muut ostettavia", () => {
    const shown = shownItems(week, []);
    expect(shown.map((i) => i.atHome)).toEqual([false, false, true]);
  });

  it("listan jälkeen kotona skannattu vähentää riviä, aiemmin skannattu ei", () => {
    const ops = [op("a", "2026-12-14T09:00:00Z", "pasta", 1000), op("b", "2026-12-14T11:00:00Z", "pasta", 1000)];
    const pasta = shownItems(week, ops)[0];
    expect(pasta.atHome).toBe(false);
    expect(pasta.grams).toBe(900);
    expect(pasta.amount).toBe("1 × pussi 400 g");
    expect(pasta.homeNote).toBe("kotona 1 × pussi 400 g");
  });

  it("riittävä määrä kotona siirtää rivin kotona oleviin; peruttu skannaus ei lasku", () => {
    const ops = [
      op("a", "2026-12-14T11:00:00Z", "riisi", 2500),
      op("b", "2026-12-14T11:00:01Z", "pasta", 2000),
      op("c", "2026-12-14T11:00:02Z", "pasta", 0, "peru", "b"),
    ];
    const shown = shownItems(week, ops);
    expect(shown[1].atHome).toBe(true);
    expect(shown[0].atHome).toBe(false);
    expect(homeSince(ops, "2026-12-14T10:00:00Z")).toEqual(new Map([["riisi", 2500]]));
  });
});
