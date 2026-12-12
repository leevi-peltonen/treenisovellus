import { describe, expect, it } from "vitest";
import { buildReview } from "./review";

describe("viikkokatsaus (#50)", () => {
  const week = "2026-12-07"; // ma
  const set = (date: string, slug: string, reps: number, weightKg: number | null, workoutId = 1) => ({ workoutId, date, slug, reps, weightKg });

  it("kokoaa treenit, ennätykset, volyymin ja ruokavalion", () => {
    const r = buildReview({
      week,
      rows: [set("2026-12-01", "hauiskaanto", 10, 10, 1), set("2026-12-08", "hauiskaanto", 10, 12, 2), set("2026-12-10", "punnerrus", 15, null, 3)],
      workoutDates: ["2026-12-01", "2026-12-08", "2026-12-10"],
      program: { weekdays: [1, 3, 5], startDate: "2026-11-01" },
      kcal: new Map([
        ["2026-12-07", 2400],
        ["2026-12-08", 2600],
      ]),
      weights: [
        { date: "2026-12-02", kg: 80 },
        { date: "2026-12-08", kg: 79.6 },
        { date: "2026-12-10", kg: 79.4 },
      ],
    });
    expect(r.planned).toBe(3);
    expect(r.done).toBe(2);
    expect(r.records).toEqual([{ slug: "hauiskaanto", kind: "paino", value: 12, previous: 10 }]);
    expect(r.volume).toBe(120);
    expect(r.volumeChange).toBeCloseTo(0.2);
    expect(r.kcalAvg).toBe(2500);
    expect(r.kcalDays).toBe(2);
    expect(r.weightChange).toBeCloseTo(-0.5);
  });

  it("ohjelman alkua edeltäviä päiviä ei lasketa suunnitelluiksi, tyhjä ruokavalio = null", () => {
    const r = buildReview({ week, rows: [], workoutDates: [], program: { weekdays: [1, 3, 5], startDate: "2026-12-09" }, kcal: new Map(), weights: [] });
    expect(r.planned).toBe(2);
    expect(r.kcalAvg).toBeNull();
    expect(r.weightChange).toBeNull();
    expect(r.volumeChange).toBeNull();
  });
});
