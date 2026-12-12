import { describe, expect, it } from "vitest";
import { DEFAULT_REMINDER, isWorkTime, nextReminderAt, plannedBreaks } from "./reminder";

const on = { ...DEFAULT_REMINDER, enabled: true };
// 2026-12-09 on keskiviikko, 2026-12-12 lauantai
const at = (d: string, h: number, m = 0) => new Date(`${d}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`);

describe("taukomuistutus", () => {
  it("vain työaikana", () => {
    expect(isWorkTime(on, at("2026-12-09", 9))).toBe(true);
    expect(isWorkTime(on, at("2026-12-09", 17))).toBe(false);
    expect(isWorkTime(on, at("2026-12-12", 10))).toBe(false);
    expect(nextReminderAt({ ...on, enabled: false }, at("2026-12-09", 9), null, null)).toBeNull();
  });

  it("väli lasketaan työajan alusta tai viimeisestä tauosta", () => {
    expect(nextReminderAt(on, at("2026-12-09", 8, 30), null, null)).toBe(at("2026-12-09", 9).getTime());
    expect(nextReminderAt(on, at("2026-12-09", 10), at("2026-12-09", 9, 40).getTime(), null)).toBe(at("2026-12-09", 10, 40).getTime());
  });

  it("myöhemmin siirtää ja työajan lopussa ei enää muistuteta", () => {
    expect(nextReminderAt(on, at("2026-12-09", 9, 5), null, at("2026-12-09", 9, 20).getTime())).toBe(at("2026-12-09", 9, 20).getTime());
    expect(nextReminderAt(on, at("2026-12-09", 16, 30), at("2026-12-09", 16, 10).getTime(), null)).toBeNull();
  });

  it("päivän taukojen määrä", () => {
    expect(plannedBreaks(on)).toBe(8);
    expect(plannedBreaks({ ...on, intervalMin: 90 })).toBe(5);
  });
});
