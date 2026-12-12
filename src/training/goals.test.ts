import { describe, expect, it } from "vitest";
import { goalKindFor, goalProgress, goalText, meetsGoal, type Goal } from "./goals";
import { addDays } from "./dates";
import { linearTrend, type SetRow } from "./stats";

const goal = (over: Partial<Goal>): Goal => ({
  id: 1,
  slug: "punnerrus",
  kind: "toistot",
  targetValue: 20,
  targetReps: null,
  deadline: null,
  createdAt: "2026-10-01 10:00:00",
  achievedAt: null,
  ...over,
});

/** Viikoittaiset treenit: toistot nousevat `step` verran viikossa. */
function weekly(slug: string, start: string, weeks: number, first: number, step: number, weightKg: number | null = null): SetRow[] {
  return Array.from({ length: weeks }, (_, i) => ({ workoutId: i + 1, date: addDays(start, i * 7), slug, reps: first + i * step, weightKg }));
}

describe("tavoitteet (#49)", () => {
  it("trendisuora", () => {
    expect(linearTrend([{ x: 0, y: 1 }, { x: 2, y: 5 }])).toEqual({ slope: 2, intercept: 1 });
    expect(linearTrend([{ x: 1, y: 1 }])).toBeNull();
  });

  it("tavoitteen laji liikkeen mukaan", () => {
    expect(goalKindFor("punnerrus")).toBe("toistot");
    expect(goalKindFor("hauiskaanto")).toBe("paino");
    expect(goalKindFor("lankku")).toBe("aika");
    expect(goalText({ kind: "paino", targetValue: 22.5, targetReps: 8 })).toBe("22,5 kg × 8");
  });

  it("painotavoite vaatii sekä painon että toistot", () => {
    const g = { kind: "paino" as const, targetValue: 22, targetReps: 8 };
    expect(meetsGoal(g, { reps: 8, weightKg: 22 })).toBe(true);
    expect(meetsGoal(g, { reps: 7, weightKg: 22 })).toBe(false);
    expect(meetsGoal(g, { reps: 12, weightKg: 20 })).toBe(false);
  });

  it("ennustaa päivän nousevasta trendistä", () => {
    const today = "2026-12-12";
    // 12, 13, 14, 15 toistoa viikon välein -> 1 toisto / vk, 20 toistoa noin 5 viikon päästä
    const rows = weekly("punnerrus", addDays(today, -21), 4, 12, 1);
    const p = goalProgress(goal({}), rows, today);
    expect(p.status).toBe("aikataulussa");
    expect(p.forecast).toBe(addDays(today, 35));
    expect(p.share).toBeCloseTo(0.75);
  });

  it("takaraja ennen ennustetta = jäljessä", () => {
    const today = "2026-12-12";
    const rows = weekly("punnerrus", addDays(today, -21), 4, 12, 1);
    expect(goalProgress(goal({ deadline: addDays(today, 14) }), rows, today).status).toBe("jaljessa");
  });

  it("ei nousua = jäljessä, liian vähän dataa = ei arviota, täyttynyt = saavutettu", () => {
    const today = "2026-12-12";
    expect(goalProgress(goal({}), weekly("punnerrus", addDays(today, -21), 4, 12, 0), today).status).toBe("jaljessa");
    expect(goalProgress(goal({}), weekly("punnerrus", addDays(today, -7), 2, 12, 1), today).status).toBe("ei-arviota");
    const done = goalProgress(goal({}), weekly("punnerrus", addDays(today, -21), 4, 17, 1), today);
    expect(done.status).toBe("saavutettu");
    expect(done.achievedOn).toBe(today);
  });
});
