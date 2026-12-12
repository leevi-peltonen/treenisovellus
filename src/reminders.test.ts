import { describe, expect, it } from "vitest";
import { isReminderDue } from "./reminders";

describe("treenimuistutus (#51)", () => {
  const s = { enabled: true, time: "17:00" };
  const at = (h: number, m: number) => new Date(2026, 11, 14, h, m);
  const today = "2026-12-14";

  it("muistuttaa treenipäivänä kellonajan jälkeen kerran", () => {
    expect(isReminderDue(s, at(17, 0), today, true, false, null)).toBe(true);
    expect(isReminderDue(s, at(16, 59), today, true, false, null)).toBe(false);
    expect(isReminderDue(s, at(18, 0), today, true, false, today)).toBe(false);
  });

  it("ei muistuta lepopäivänä, tehdyn treenin jälkeen eikä pois kytkettynä", () => {
    expect(isReminderDue(s, at(18, 0), today, false, false, null)).toBe(false);
    expect(isReminderDue(s, at(18, 0), today, true, true, null)).toBe(false);
    expect(isReminderDue({ ...s, enabled: false }, at(18, 0), today, true, false, null)).toBe(false);
  });
});
