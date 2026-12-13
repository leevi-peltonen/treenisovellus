import { describe, expect, it } from "vitest";
import { FOODS } from "../../src/diet/foods";
import type { SharedList } from "../../src/shopping/shareCode";
import { applyScan, defaultPack, isStoreCode, isValidEan, normalizeEan, packsNeeded, parseOff, progressLabel, suggestFoods } from "./barcode";
import { clearChecks, mergeImport, toggle } from "./store";

const list: SharedList = {
  week: "2026-12-14",
  groups: ["Viljat", "Liha"],
  items: [
    { name: "Pasta, keitetty", amount: "2 × pussi 400 g", group: 0, foodKey: "pasta", grams: 1900 },
    { name: "Naudan jauheliha 10 %, kypsä", amount: "1 × rasia 400 g", group: 1, foodKey: "jauheliha", grams: 280 },
    { name: "Porkkana", amount: "5 kpl (300 g)", group: 0, foodKey: "porkkana", grams: 300 },
  ],
};
const week = () => mergeImport(undefined, list);

describe("viivakoodin tunnistus", () => {
  it("tarkistaa EAN-13-, EAN-8- ja UPC-A-koodin tarkistusnumeron", () => {
    expect(isValidEan("4006381333931")).toBe(true);
    expect(isValidEan("4006381333932")).toBe(false);
    expect(isValidEan("73513537")).toBe(true);
    expect(isValidEan("036000291452")).toBe(true);
    expect(isValidEan("12345")).toBe(false);
    expect(isValidEan("abcdefghijklm")).toBe(false);
  });

  it("tallentaa UPC-A:n 13-numeroisena ja tunnistaa kaupan omat koodit", () => {
    expect(normalizeEan("036000291452")).toBe("0036000291452");
    expect(isStoreCode("2312345012345")).toBe(true);
    expect(isStoreCode("6410405082657")).toBe(false);
  });
});

describe("ruoan ehdotus", () => {
  it("löytää ruoan kaupan tuotenimestä ja nostaa listan rivit ensin", () => {
    expect(suggestFoods("Atria jauheliha 10 % 400 g", FOODS)[0].key).toBe("jauheliha");
    expect(suggestFoods("Pirkka täysjyväpasta", FOODS)[0].key).toBe("tajyvapasta");
    const withList = suggestFoods("Pirkka täysjyväpasta", FOODS, ["pasta"]);
    expect(withList[0].key).toBe("pasta");
    expect(withList.map((f) => f.key)).toContain("tajyvapasta");
  });

  it("pakkauksen oletus tulee ruoan kauppapakkauksesta, muuten Open Food Factsista", () => {
    const food = (k: string) => FOODS.find((f) => f.key === k)!;
    expect(defaultPack(food("pasta"), 500)).toEqual({ grams: 1000, label: "pussi 400 g" });
    expect(defaultPack(food("porkkana"), 1000)).toEqual({ grams: 1000, label: "1000 g" });
    expect(defaultPack(food("porkkana"), null)).toEqual({ grams: 60, label: "1 kpl" });
  });

  it("lukee Open Food Factsin vastauksen", () => {
    expect(
      parseOff({ product: { product_name: "Jauheliha 10 %", brands: "Atria,Kesko", quantity: "400 g", product_quantity: "400", product_quantity_unit: "g" } }),
    ).toEqual({
      name: "Atria Jauheliha 10 % 400 g",
      grams: 400,
      quantity: "400 g",
    });
    expect(
      parseOff({ product: { product_name_fi: "Täysjyväpasta", product_name: "Wholegrain pasta", product_quantity: 1, product_quantity_unit: "kg" } })?.grams,
    ).toBe(1000);
    expect(parseOff({ status: 0 })).toBeNull();
    expect(parseOff({ product: { product_name: "" } })).toBeNull();
  });
});

describe("skannaus kaupassa", () => {
  it("usean pakkauksen rivi ruksitaan vasta, kun kaikki on skannattu", () => {
    const pasta = { kind: "ruoka" as const, foodKey: "pasta", grams: 1000 };
    const item = list.items[0];
    expect(packsNeeded(item)).toBe(2);
    const first = applyScan(week(), pasta);
    expect(first.hit).toBe(true);
    expect(first.week.checked).toEqual([]);
    expect(first.message).toBe("Pasta, keitetty 1/2");
    const second = applyScan(first.week, pasta);
    expect(second.week.checked).toEqual(["Pasta, keitetty"]);
    expect(second.message).toBe("Pasta, keitetty ✓ 2/2");
  });

  it("yksi rasia riittää, vaikka tarve on hieman yli pakkauksen", () => {
    const r = applyScan(week(), { kind: "ruoka", foodKey: "jauheliha", grams: 300 });
    expect(r.week.checked).toEqual(["Naudan jauheliha 10 %, kypsä"]);
  });

  it("grammoina myytävä rivi näyttää edistymisen grammoina", () => {
    const r = applyScan(week(), { kind: "ruoka", foodKey: "porkkana", grams: 200 });
    expect(r.week.checked).toEqual([]);
    expect(progressLabel(list.items[2], 200)).toBe("200 / 300 g");
    expect(applyScan(r.week, { kind: "ruoka", foodKey: "porkkana", grams: 200 }).week.checked).toEqual(["Porkkana"]);
  });

  it("listalta puuttuva tuote ei muuta listaa", () => {
    const w = week();
    const r = applyScan(w, { kind: "ruoka", foodKey: "broileri", grams: 340 });
    expect(r.hit).toBe(false);
    expect(r.week).toBe(w);
  });

  it("version 1 listan rivi löytyy ruoan nimellä", () => {
    const v1 = mergeImport(undefined, {
      week: "2026-12-14",
      groups: ["Liha"],
      items: [{ name: "Naudan jauheliha 10 %, kypsä", amount: "1 × rasia 400 g", group: 0 }],
    });
    expect(applyScan(v1, { kind: "ruoka", foodKey: "jauheliha", grams: 300 }).week.checked).toEqual(["Naudan jauheliha 10 %, kypsä"]);
  });

  it("oma tuote ruksii saman nimisen oman rivin", () => {
    const w = { ...week(), own: [{ id: "a1", name: "Talouspaperi" }] };
    expect(applyScan(w, { kind: "oma", name: "talouspaperi" }).week.checked).toEqual(["oma:a1"]);
  });

  it("ruksin poisto ja tyhjennys nollaavat skannaukset", () => {
    const scanned = applyScan(applyScan(week(), { kind: "ruoka", foodKey: "pasta", grams: 1000 }).week, { kind: "ruoka", foodKey: "pasta", grams: 1000 }).week;
    const un = toggle(scanned, "Pasta, keitetty");
    expect(un.scanned).toEqual({});
    expect(clearChecks(scanned)).toMatchObject({ checked: [], scanned: {} });
  });

  it("uusi lista säilyttää skannaukset riveille, jotka ovat yhä listalla", () => {
    const scanned = applyScan(week(), { kind: "ruoka", foodKey: "pasta", grams: 1000 }).week;
    const next = mergeImport(scanned, { ...list, items: [list.items[0]] });
    expect(next.scanned).toEqual({ "Pasta, keitetty": 1000 });
  });
});
