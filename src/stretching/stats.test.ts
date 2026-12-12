import { describe, expect, it } from "vitest";
import { breaksToday, goalProgress, streak, weeklyMinutes } from "./stats";

const s = (date: string, routineType: "taukojumppa" | "lantion-asento" | "iltavenyttely" = "iltavenyttely", durationSec = 600) => ({ date, routineType, durationSec });

describe("venyttelyn tilastot", () => {
  it("putki laskee peräkkäiset päivät, tänään tai eilen alkaen", () => {
    const list = [s("2026-12-10"), s("2026-12-11"), s("2026-12-11"), s("2026-12-08")];
    expect(streak(list, "2026-12-11")).toBe(2);
    expect(streak(list, "2026-12-12")).toBe(2);
    expect(streak(list, "2026-12-13")).toBe(0);
  });

  it("viikon minuutit", () => {
    // 2026-12-07 on maanantai
    const w = weeklyMinutes([s("2026-12-07"), s("2026-12-13", "taukojumppa", 180), s("2026-12-06")], 2, "2026-12-12");
    expect(w).toEqual([
      { week: "2026-12-07", minutes: 13 },
      { week: "2026-11-30", minutes: 10 },
    ]);
  });

  it("tavoitteen toteuma ja päivän taukojumpat", () => {
    const list = [s("2026-12-07", "lantion-asento"), s("2026-12-08", "taukojumppa"), s("2026-12-08", "taukojumppa"), s("2026-12-09", "taukojumppa")];
    expect(goalProgress(list, { pelvisPerWeek: 3, breaksOnWorkdays: true }, "2026-12-09")).toEqual({ pelvis: 1, pelvisGoal: 3, breakDays: 2, breakDaysGoal: 3 });
    expect(breaksToday(list, "2026-12-08")).toBe(2);
  });
});
