import { describe, expect, it } from "vitest";
import { muscleGroupsOf, suggestStretching } from "./today";

const goal = { pelvisPerWeek: 3, breaksOnWorkdays: true };
// 2026-12-09 on keskiviikko, 2026-12-12 lauantai
describe("päivän venyttelyehdotukset", () => {
  it("treenipäivänä lämmittely ennen treeniä ja venyttely sen jälkeen", () => {
    const before = suggestStretching({ today: "2026-12-09", isTrainingDay: true, trainedToday: false, goal, sessions: [] });
    expect(before.map((s) => s.type)).toEqual(["lammittely", "taukojumppa"]);
    const after = suggestStretching({ today: "2026-12-09", isTrainingDay: true, trainedToday: true, goal, sessions: [] });
    expect(after[0].type).toBe("treenin-jalkeen");
  });

  it("lepopäivänä lantion asento, kunnes viikon tavoite täyttyy", () => {
    const s = suggestStretching({ today: "2026-12-12", isTrainingDay: false, trainedToday: false, goal, sessions: [] });
    expect(s.map((x) => x.type)).toEqual(["lantion-asento"]);
    const full = ["2026-12-07", "2026-12-08", "2026-12-09"].map((date) => ({ date, routineType: "lantion-asento" as const, durationSec: 600 }));
    const s2 = suggestStretching({ today: "2026-12-12", isTrainingDay: false, trainedToday: false, goal, sessions: full });
    expect(s2.map((x) => x.type)).toEqual(["iltavenyttely"]);
    const s3 = suggestStretching({ today: "2026-12-12", isTrainingDay: false, trainedToday: false, goal, sessions: full, pelvisFlag: true });
    expect(s3[0].type).toBe("lantion-asento");
  });

  it("merkitsee tänään tehdyt", () => {
    const s = suggestStretching({ today: "2026-12-09", isTrainingDay: false, trainedToday: false, goal, sessions: [{ date: "2026-12-09", routineType: "taukojumppa", durationSec: 180 }] });
    expect(s.find((x) => x.type === "taukojumppa")?.done).toBe(true);
  });

  it("lihasryhmät liikkeistä", () => {
    expect(muscleGroupsOf(["kyykky", "penkkipunnerrus", "kyykky"])).toEqual(["Jalat", "Rinta"]);
  });
});
