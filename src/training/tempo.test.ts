import { describe, expect, it } from "vitest";
import { metronomeAt, parseTempo, repSeconds } from "./tempo";

describe("tempo (#89)", () => {
  it("lukee tempon", () => {
    expect(parseTempo("3-1-1-0")).toEqual([3, 1, 1, 0]);
    expect(parseTempo(" 2 - 0 - 1 - 0 ")).toEqual([2, 0, 1, 0]);
    expect(parseTempo("3-1-1")).toBeNull();
    expect(parseTempo("0-1-0-1")).toBeNull();
    expect(parseTempo("a-b-c-d")).toBeNull();
    expect(repSeconds([3, 1, 1, 0])).toBe(5);
  });

  it("metronomin vaiheet ja toistot", () => {
    const t = parseTempo("3-1-1-0")!;
    expect(metronomeAt(t, 0)).toMatchObject({ rep: 1, phase: 0, depth: 0 });
    expect(metronomeAt(t, 1.5)).toMatchObject({ rep: 1, phase: 0, depth: 0.5 });
    expect(metronomeAt(t, 3.5)).toMatchObject({ rep: 1, phase: 1, depth: 1 });
    expect(metronomeAt(t, 4.5)).toMatchObject({ rep: 1, phase: 2 });
    // Nollan mittainen yläpito ohitetaan: 5 s kohdalla alkaa toinen toisto.
    expect(metronomeAt(t, 5.2)).toMatchObject({ rep: 2, phase: 0 });
  });
});
