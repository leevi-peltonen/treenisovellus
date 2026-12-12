import { describe, expect, it } from "vitest";
import type { SharedList } from "../../src/shopping/shareCode";
import { isoWeekNumber, weekLabel } from "./format";
import { addOwn, defaultWeek, mergeImport, pruneOld, removeOwn, toggle, type StoredWeek } from "./store";

const list = (week: string, names: string[]): SharedList => ({ week, groups: ["Kasvikset"], items: names.map((name) => ({ name, amount: "1 kg", group: 0 })) });

describe("puhelimen ostoslista", () => {
  it("uusi lista säilyttää ruksit samoille tuotteille ja omat tuotteet", () => {
    let w: StoredWeek = mergeImport(undefined, list("2026-12-14", ["Peruna", "Porkkana", "Tomaatti"]));
    w = addOwn(w, "Maito", "a1");
    w = toggle(toggle(toggle(w, "Peruna"), "Tomaatti"), "oma:a1");
    const next = mergeImport(w, list("2026-12-14", ["Peruna", "Kurkku"]));
    expect(next.items.map((i) => i.name)).toEqual(["Peruna", "Kurkku"]);
    expect(next.checked.sort()).toEqual(["Peruna", "oma:a1"]);
    expect(next.own).toEqual([{ id: "a1", name: "Maito" }]);
  });

  it("ruksi vaihtuu napautuksella ja oman tuotteen poisto poistaa ruksin", () => {
    let w = addOwn(mergeImport(undefined, list("2026-12-14", ["Peruna"])), "Maito", "a1");
    w = toggle(w, "Peruna");
    expect(w.checked).toEqual(["Peruna"]);
    expect(toggle(w, "Peruna").checked).toEqual([]);
    w = removeOwn(toggle(w, "oma:a1"), "a1");
    expect(w.own).toEqual([]);
    expect(w.checked).toEqual(["Peruna"]);
  });

  it("poistaa yli 4 viikkoa vanhat listat", () => {
    const weeks = Object.fromEntries(["2026-11-09", "2026-11-16", "2026-12-07", "2026-12-14", "2026-12-21"].map((w) => [w, mergeImport(undefined, list(w, []))]));
    expect(Object.keys(pruneOld(weeks, "2026-12-14"))).toEqual(["2026-11-16", "2026-12-07", "2026-12-14", "2026-12-21"]);
  });

  it("valitsee kuluvan viikon, muuten seuraavan tai uusimman", () => {
    const w = (d: string) => mergeImport(undefined, list(d, []));
    expect(defaultWeek({ "2026-12-07": w("2026-12-07"), "2026-12-14": w("2026-12-14") }, "2026-12-14")).toBe("2026-12-14");
    expect(defaultWeek({ "2026-12-07": w("2026-12-07"), "2026-12-21": w("2026-12-21") }, "2026-12-14")).toBe("2026-12-21");
    expect(defaultWeek({ "2026-12-07": w("2026-12-07") }, "2026-12-14")).toBe("2026-12-07");
    expect(defaultWeek({}, "2026-12-14")).toBeNull();
  });
});

describe("viikon otsikko", () => {
  it("ISO-viikko ja päivämäärät", () => {
    expect(isoWeekNumber("2026-12-14")).toBe(51);
    expect(isoWeekNumber("2026-12-28")).toBe(53);
    expect(isoWeekNumber("2027-01-04")).toBe(1);
    expect(weekLabel("2026-12-14")).toBe("Viikko 51 · 14.–20.12.");
    expect(weekLabel("2026-11-30")).toBe("Viikko 49 · 30.11.–6.12.");
  });
});
