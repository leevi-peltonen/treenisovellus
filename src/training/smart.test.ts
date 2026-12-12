import { describe, expect, it } from "vitest";
import { suggest } from "./progression";
import { generateProgram, type ProgramSettings } from "./generator";
import { HOME_INVENTORY, type Inventory } from "./inventory";
import { isLowReadiness } from "./prefs";

const home: Inventory = { ...HOME_INVENTORY, dumbbell: { kind: "valitsin", min: 2, max: 24, step: 2 }, kettlebells: [5] };
const sets = (n: number, reps: number, weightKg: number | null) => Array.from({ length: n }, () => ({ reps, weightKg }));
const t = { sets: 3, repsMin: 8, repsMax: 12, weightKg: null };
const meta = (feel?: "kevyt" | "sopiva" | "raskas") => [{ date: "2026-12-10", feel }];

describe("tuntuma (#45)", () => {
  it("kevyt: paino nousee kaksi askelta", () => {
    const s = suggest("hauiskaanto", t, [sets(3, 12, 10)], { inventory: home, sessions: meta("kevyt") });
    expect(s.advice).toBe("nosta");
    expect(s.sets[0].weightKg).toBe(14);
    expect(suggest("hauiskaanto", t, [sets(3, 12, 10)], { inventory: home, sessions: meta("sopiva") }).sets[0].weightKg).toBe(12);
  });

  it("raskas: paino pysyy, vaikka yläraja meni", () => {
    const s = suggest("hauiskaanto", t, [sets(3, 12, 10)], { inventory: home, sessions: meta("raskas") });
    expect(s.advice).toBe("pida");
    expect(s.sets[0].weightKg).toBe(10);
  });

  it("kevyt nostaa toistoja kahdella, kun yläraja ei vielä mennyt", () => {
    const s = suggest("hauiskaanto", t, [sets(3, 9, 10)], { inventory: home, sessions: meta("kevyt") });
    expect(s.sets[0].reps).toBe(11);
  });

  it("kehonpainoliikkeessä kevyt = +2 ja raskas = sama", () => {
    const h = [sets(3, 10, null)];
    expect(suggest("punnerrus", t, h, { sessions: meta("kevyt") }).sets[0].reps).toBe(12);
    expect(suggest("punnerrus", t, h, { sessions: meta("raskas") }).sets[0].reps).toBe(10);
  });
});

describe("vältettävät liikkeet (#46)", () => {
  it("generaattori valitsee saman liikemallin seuraavan ehdokkaan", () => {
    const base: ProgramSettings = { level: "keskitaso", goal: "lihasmassa", weekdays: [1, 3, 5], equipment: home.items, inventory: home };
    const before = generateProgram(base).days.flatMap((d) => d.exercises.map((e) => e.slug));
    expect(before).toContain("goblet-kyykky");
    const after = generateProgram({ ...base, avoid: ["goblet-kyykky"] }).days.flatMap((d) => d.exercises.map((e) => e.slug));
    expect(after).not.toContain("goblet-kyykky");
    expect(after.length).toBeGreaterThanOrEqual(before.length - 1);
  });
});

describe("päivän vire (#47)", () => {
  it("huono uni tai energia = kevyempi päivä", () => {
    expect(isLowReadiness(null)).toBe(false);
    expect(isLowReadiness({ sleep: 2, energy: 3 })).toBe(false);
    expect(isLowReadiness({ sleep: 1, energy: 3 })).toBe(true);
  });

  it("huonona päivänä paino ei nouse", () => {
    const s = suggest("hauiskaanto", t, [sets(3, 12, 10)], { inventory: home, lowReadiness: true });
    expect(s.advice).toBe("pida");
    expect(s.sets[0].weightKg).toBe(10);
    expect(s.note).toContain("Väsynyt päivä");
  });
});

describe("kehon tavoite (#54)", () => {
  it("rasvanpudotuksessa paino pysyy, vaikka alaraja jää kahdesti vajaaksi", () => {
    const h = [sets(3, 6, 10), sets(3, 6, 10)];
    expect(suggest("hauiskaanto", t, h, { inventory: home }).advice).toBe("kevenna");
    const s = suggest("hauiskaanto", t, h, { inventory: home, bodyGoal: "pudotus" });
    expect(s.advice).toBe("pida");
    expect(s.sets[0].weightKg).toBe(10);
    expect(s.note).toContain("Rasvanpudotus");
  });
});
