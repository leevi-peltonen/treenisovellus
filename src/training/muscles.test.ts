import { describe, expect, it } from "vitest";
import { generateProgram, LEVELS } from "./generator";
import { HOME_INVENTORY } from "./inventory";
import { balanceOf, balanceWarnings, exerciseTargets, plannedWeeklySets, weeklyRegionSets } from "./muscles";

describe("lihaskartta (#48)", () => {
  it("lukee kohdelihakset liikepankin tekstistä", () => {
    expect(Object.fromEntries(exerciseTargets("kyykky"))).toEqual({ Etureidet: 1, Pakarat: 0.5, Takareidet: 0.5 });
    // Lonkkasaranassa pakarat ja takareidet ovat molemmat pääkohteita
    expect(exerciseTargets("kasipainomaastaveto").get("Takareidet")).toBe(1);
    expect(exerciseTargets("kasipainomaastaveto").get("Pakarat")).toBe(1);
    expect(exerciseTargets("penkkipunnerrus").get("Rinta")).toBe(1);
    expect(exerciseTargets("penkkipunnerrus").get("Ojentajat")).toBe(0.5);
  });

  it("laskee vain valitun viikon sarjat", () => {
    const rows = [
      { workoutId: 1, date: "2026-12-07", slug: "penkkipunnerrus", reps: 8, weightKg: 60 },
      { workoutId: 1, date: "2026-12-07", slug: "penkkipunnerrus", reps: 8, weightKg: 60 },
      { workoutId: 2, date: "2026-12-14", slug: "penkkipunnerrus", reps: 8, weightKg: 60 },
    ];
    const week = weeklyRegionSets(rows, "2026-12-12");
    expect(week.get("Rinta")).toBe(2);
    expect(week.get("Ojentajat")).toBe(1);
    expect(week.get("Pohkeet")).toBe(0);
  });

  it("luokittelee sarjamäärän", () => {
    expect(balanceOf(0, [10, 20])).toBe("ei");
    expect(balanceOf(6, [10, 20])).toBe("vahan");
    expect(balanceOf(12, [10, 20])).toBe("sopivasti");
    expect(balanceOf(24, [10, 20])).toBe("paljon");
  });

  it("generaattori tasapainottaa kotiohjelman isot lihasryhmät suositukseen", () => {
    for (const level of LEVELS) {
      const weekdays = [1, 3, 5];
      const p = generateProgram({ level, goal: "lihasmassa", weekdays, equipment: HOME_INVENTORY.items, inventory: HOME_INVENTORY });
      expect(balanceWarnings({ weekdays, days: p.days }, level)).toEqual([]);
      for (const d of p.days) for (const e of d.exercises) expect(e.sets).toBeLessThanOrEqual(5);
    }
  });

  it("varoittaa, jos ohjelmasta puuttuu iso lihasryhmä", () => {
    const p = { weekdays: [1, 3, 5], days: [{ exercises: [{ slug: "penkkipunnerrus", sets: 4 }, { slug: "kulmasoutu", sets: 4 }] }] };
    const w = balanceWarnings(p, "keskitaso");
    expect(w.map((x) => x.region)).toContain("Etureidet");
    expect(plannedWeeklySets(p).get("Rinta")).toBe(12);
  });
});
