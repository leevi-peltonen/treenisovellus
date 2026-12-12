import { describe, expect, it } from "vitest";
import { circuitRestCue, circuitWorkCue, exerciseCue, say, setCue, stretchCue } from "./voice";

describe("ääniohjaus (#88)", () => {
  it("sarjan ohje", () => {
    expect(setCue({ setNo: 2, total: 3, warmup: false, reps: 10, timed: false, weightKg: 12.5 })).toBe("Sarja 2 kolmesta. 10 toistoa, 12,5 kiloa.");
    expect(setCue({ setNo: 1, total: 2, warmup: true, reps: 8, timed: false, weightKg: 6 })).toBe("Lämmittelysarja 1. 8 toistoa, 6 kiloa.");
    expect(setCue({ setNo: 1, total: 3, warmup: false, reps: 30, timed: true, weightKg: null })).toBe("Sarja 1 kolmesta. 30 sekuntia.");
    expect(setCue({ setNo: 1, total: 3, warmup: false, reps: null, timed: false, weightKg: null })).toBe("Sarja 1 kolmesta.");
  });

  it("liikkeen ja venytyksen ohje", () => {
    expect(exerciseCue("Kyykky", 3)).toBe("Seuraava liike: Kyykky. 3 sarjaa.");
    expect(stretchCue({ name: "Kyyhkyasento", side: "vasen", seconds: 30, reps: null })).toBe("Kyyhkyasento, vasen puoli. 30 sekuntia.");
    expect(stretchCue({ name: "Kissa–lehmä", side: null, seconds: 40, reps: 8 })).toBe("Kissa–lehmä. 8 toistoa.");
  });

  it("kuntopiirin ohjeet (#90)", () => {
    expect(circuitWorkCue("Kahvakuulaheilautus", 40)).toBe("Kahvakuulaheilautus, 40 sekuntia.");
    expect(circuitRestCue("Punnerrus", null)).toBe("Lepo. Seuraavaksi punnerrus.");
    expect(circuitRestCue("Punnerrus", 2)).toBe("Kierros 2 alkaa pian. Seuraavaksi punnerrus.");
  });

  it("ei kaadu ilman puhesynteesiä", () => {
    expect(say("Testi")).toBe(false);
  });
});
