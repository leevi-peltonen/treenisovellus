import { describe, expect, it } from "vitest";
import { compareResults, retestDue, suggestsAnteriorTilt, weightsFromAnswers, MOBILITY_TESTS } from "./mobility";
import { STRETCH_ANIMATIONS } from "../anim/stretchAnimations";
import { buildSteps, countsAsDone, remainingSeconds, stepPhase, summarize } from "./session";

describe("liikkuvuustestit", () => {
  it("jokaisella testillä on animaatio ja vaihtoehdot", () => {
    for (const t of MOBILITY_TESTS) {
      expect(STRETCH_ANIMATIONS[t.animation], t.id).toBeDefined();
      expect(t.options.length).toBeGreaterThan(1);
    }
  });

  it("vastaukset muuttuvat painotuksiksi", () => {
    expect(weightsFromAnswers({ thomas: "molemmat", seina: "enemman" })).toEqual({ "Lonkka ja lantio": 3, Etureidet: 2, Alaselkä: 1 });
    expect(weightsFromAnswers({})).toEqual({});
  });

  it("etukallistuma vaatii sekä lonkankoukistajat että seinätestin", () => {
    expect(suggestsAnteriorTilt({ thomas: "reisi-koholla", seina: "enemman" })).toBe(true);
    expect(suggestsAnteriorTilt({ thomas: "reisi-koholla", seina: "kammen" })).toBe(false);
    expect(suggestsAnteriorTilt({ thomas: "normaali", seina: "enemman" })).toBe(false);
  });

  it("uusintatesti 4 viikon välein ja vertailu", () => {
    expect(retestDue(null, "2026-12-12")).toBe(true);
    expect(retestDue({ date: "2026-11-20" }, "2026-12-12")).toBe(false);
    expect(retestDue({ date: "2026-11-14" }, "2026-12-12")).toBe(true);
    expect(compareResults({ "jalan-nosto": "alle-70" }, { "jalan-nosto": "70-80" })).toEqual([
      { area: "Takareidet", change: -1 },
      { area: "Pohkeet", change: -1 },
    ]);
  });
});

describe("ohjattu venyttely", () => {
  const steps = buildSteps([
    { slug: "lonkankoukistajan-venytys", dose: { seconds: 30 } },
    { slug: "kissa-lehma", dose: { reps: 4 } },
  ]);

  it("toispuolinen venytys jakautuu kahteen askeleeseen", () => {
    expect(steps.map((s) => s.side)).toEqual(["vasen", "oikea", null]);
  });

  it("vaiheet: siirtymä, pito ja toistolaskuri", () => {
    expect(stepPhase(steps[0], 2)).toEqual({ kind: "siirtyma", left: 3 });
    expect(stepPhase(steps[0], 15)).toEqual({ kind: "pito", left: 20 });
    const rep = steps[2].repSeconds;
    expect(stepPhase(steps[2], 5 + rep * 1.5)).toMatchObject({ kind: "toistot", rep: 2 });
  });

  it("jäljellä oleva aika ja kirjaus", () => {
    expect(remainingSeconds(steps, 0, 0)).toBe(35 + 35 + 5 + 4 * steps[2].repSeconds);
    expect(countsAsDone(steps[0], 10)).toBe(false);
    expect(countsAsDone(steps[0], 20)).toBe(true);
    expect(summarize(steps, new Set([0, 1]), 80)).toEqual({ stretches: ["lonkankoukistajan-venytys"], durationSec: 80 });
  });
});
