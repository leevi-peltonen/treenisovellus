import { describe, expect, it } from "vitest";
import { buildExportFiles, csvCell, toCsv } from "./exporter";

describe("tietojen vienti (#92)", () => {
  it("CSV Excelin suomenkieliseen muotoon", () => {
    expect(csvCell(12.5)).toBe("12,5");
    expect(csvCell(null)).toBe("");
    expect(csvCell('Puuro; "kaura"')).toBe('"Puuro; ""kaura"""');
    const csv = toCsv(["A", "B"], [[1.25, "x"]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toBe("﻿A;B\r\n1,25;x\r\n");
  });

  it("tiedostot ja suomenkieliset nimet", () => {
    const files = buildExportFiles(
      {
        sets: [{ date: "2026-12-10", time: "17:05", workout: "Koko keho A", slug: "goblet-kyykky", setNumber: 1, reps: 10, weightKg: 12.5 }],
        meals: [{ date: "2026-12-10", slot: "lounas", name: "Kanasalaatti", grams: 350, kcal: 520, protein: 42.3, carbs: 30, fat: 22 }],
        weights: [{ date: "2026-12-10", kg: 82.4 }],
        stretches: [{ date: "2026-12-10", time: "12:00", routine: "taukojumppa", durationSec: 180, stretches: ["kyyhkyasento"] }],
        mobility: [{ date: "2026-12-01", answers: { thomas: "reisi-koholla" } }],
        circuits: [{ date: "2026-12-12", time: "10:00", level: "keskitaso", rounds: 3, roundsDone: 3, durationSec: 930, exercises: ["kahvakuulaheilautus", "punnerrus"] }],
      },
      "2026-12-12",
    );
    expect(files.map((f) => f.name)).toEqual(["treenit.csv", "ateriat.csv", "kuntopiirit.csv", "paino.csv", "venyttelyt.csv", "liikkuvuustestit.csv", "kaikki.json"]);
    const byName = Object.fromEntries(files.map((f) => [f.name, f.content]));
    expect(byName["treenit.csv"]).toContain("2026-12-10;17:05;Koko keho A;Goblet-kyykky;1;10;12,5");
    expect(byName["ateriat.csv"]).toContain("Lounas;Kanasalaatti;350;520;42,3;30;22");
    expect(byName["paino.csv"]).toContain("2026-12-10;82,4");
    expect(byName["kuntopiirit.csv"]).toContain("2026-12-12;10:00;Keskitaso;3;3;15,5;Kahvakuulaheilautus, Punnerrus");
    expect(byName["venyttelyt.csv"]).toContain("Taukojumppa;3;Kyyhkyasento");
    expect(byName["liikkuvuustestit.csv"]).not.toContain("reisi-koholla");
    expect(JSON.parse(byName["kaikki.json"]).vietyPaivana).toBe("2026-12-12");
  });
});
