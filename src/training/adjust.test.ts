import { describe, expect, it } from "vitest";
import {
  goalSetCounts,
  breakPct,
  breakStatus,
  deloadSets,
  deloadStatus,
  deloadWeight,
  dumbbellSetup,
  estimateMinutes,
  fitToBudget,
  mainCount,
  orderForDumbbells,
  warmupSets,
} from "./adjust";
import { suggest } from "./progression";
import { HOME_INVENTORY, type Inventory } from "./inventory";

const home: Inventory = { ...HOME_INVENTORY, dumbbell: { kind: "valitsin", min: 2, max: 24, step: 2 }, kettlebells: [5] };
const sets = (n: number, reps: number, weightKg: number | null) => Array.from({ length: n }, () => ({ reps, weightKg }));
const t = { sets: 3, repsMin: 8, repsMax: 12, weightKg: null };

describe("tauon jälkeinen paluu (#38)", () => {
  it("tunnistaa tauon ja sen pituuden", () => {
    expect(breakStatus(["2026-12-01"], "2026-12-08")).toBeNull();
    expect(breakStatus([], "2026-12-08")).toBeNull();
    expect(breakStatus(["2026-11-20", "2026-11-18"], "2026-12-08")).toMatchObject({ daysOff: 18, sessionsSince: 0, lastBefore: "2026-11-20", pct: 15 });
    // Paluutreeni tehty eilen: yksi treeni tauon jälkeen.
    expect(breakStatus(["2026-12-07", "2026-11-20"], "2026-12-08")).toMatchObject({ sessionsSince: 1, lastBefore: "2026-11-20" });
    expect(breakStatus(["2026-12-07", "2026-12-05", "2026-12-03", "2026-11-20"], "2026-12-08")).toBeNull();
  });

  it("kevennys 10–20 % tauon pituuden mukaan", () => {
    expect(breakPct(10)).toBe(0);
    expect(breakPct(12)).toBe(10);
    expect(breakPct(20)).toBe(15);
    expect(breakPct(40)).toBe(20);
  });

  it("ensimmäinen treeni tauon jälkeen kevenee", () => {
    const breakInfo = breakStatus(["2026-11-20"], "2026-12-08");
    const s = suggest("hauiskaanto", t, [sets(3, 12, 20)], { inventory: home, breakInfo, sessions: [{ date: "2026-11-20" }] });
    expect(s.advice).toBe("kevenna");
    expect(s.sets[0].weightKg).toBe(16); // 20 × 0,85 = 17 → lähin oma paino 16 (tasapeli kevyempään)
    expect(s.note).toContain("Tauko 18 päivää");
  });

  it("kehonpainoliikkeessä toistotavoite laskee", () => {
    const breakInfo = breakStatus(["2026-11-01"], "2026-12-08");
    const s = suggest("punnerrus", { ...t, repsMin: 10, repsMax: 20 }, [sets(3, 20, null)], { breakInfo, sessions: [{ date: "2026-11-01" }] });
    expect(s.sets[0].reps).toBe(16);
  });

  it("painot palaavat tauon edeltävälle tasolle kahdessa askeleessa", () => {
    const history = [sets(3, 8, 16), sets(3, 12, 20)];
    const sessions = [{ date: "2026-12-07" }, { date: "2026-11-20" }];
    const breakInfo = breakStatus(["2026-12-07", "2026-11-20"], "2026-12-09");
    const second = suggest("hauiskaanto", t, history, { inventory: home, breakInfo, sessions });
    expect(second.advice).toBe("nosta");
    expect(second.sets[0].weightKg).toBe(18);
    const third = suggest("hauiskaanto", t, [sets(3, 8, 18), ...history], {
      inventory: home,
      breakInfo: breakStatus(["2026-12-09", "2026-12-07", "2026-11-20"], "2026-12-11"),
      sessions: [{ date: "2026-12-09" }, ...sessions],
    });
    expect(third.sets[0].weightKg).toBe(20);
  });

  it("paluu ei nosta, jos alaraja jäi vajaaksi", () => {
    const s = suggest("hauiskaanto", t, [sets(3, 6, 16), sets(3, 12, 20)], {
      inventory: home,
      breakInfo: breakStatus(["2026-12-07", "2026-11-20"], "2026-12-09"),
      sessions: [{ date: "2026-12-07" }, { date: "2026-11-20" }],
    });
    expect(s.sets[0].weightKg).toBe(16);
  });
});

describe("kevennysviikko (#39)", () => {
  const program = { startDate: "2026-11-02", blockWeeks: 8 };
  it("jakson viimeinen viikko on kevennysviikko", () => {
    expect(deloadStatus(program, null, "2026-12-20").active).toBe(false);
    expect(deloadStatus(program, null, "2026-12-21")).toMatchObject({ active: true, reason: "jakso", to: "2026-12-27" });
    expect(deloadStatus(program, "2026-12-01", "2026-12-04")).toMatchObject({ active: true, reason: "jumitus" });
  });

  it("noin 40 % vähemmän sarjoja ja 10 % kevyempi paino", () => {
    expect(deloadSets(3)).toBe(2);
    expect(deloadSets(4)).toBe(2);
    expect(deloadSets(1)).toBe(1);
    expect(deloadWeight("hauiskaanto", 20, home)).toBe(18);
    expect(deloadWeight("kahvakuulaheilautus", 5, home)).toBe(5);
    const s = suggest("hauiskaanto", t, [sets(3, 10, 20)], { inventory: home, deload: true });
    expect(s.advice).toBe("kevennys");
    expect(s.sets).toHaveLength(2);
    expect(s.sets[0].weightKg).toBe(18);
  });
});

describe("lämmittely ja käsipainot (#40)", () => {
  it("lämmittelysarjat 50 % ja 75 % omiin painoihin pyöristettynä", () => {
    expect(warmupSets("hauiskaanto", 20, home)).toEqual([
      { reps: 8, weightKg: 10 },
      { reps: 5, weightKg: 14 },
    ]);
    expect(warmupSets("punnerrus", null, home)).toEqual([]);
    expect(warmupSets("kahvakuulaheilautus", 5, home)).toEqual([]);
  });

  it("säätöohje ja levyt per puoli", () => {
    expect(dumbbellSetup("hauiskaanto", 12, home)).toBe("Säädä käsipainot 12 kg");
    const plates: Inventory = { ...home, dumbbell: { kind: "levyt", handleKg: 2, platePairs: [5, 2.5, 1.25] } };
    expect(dumbbellSetup("hauiskaanto", 9.5, plates)).toBe("Säädä käsipainot 9,5 kg (levyt per puoli: 2,5 + 1,25)");
    expect(dumbbellSetup("punnerrus", 10, home)).toBeNull();
  });

  it("apuliikkeet ryhmitellään käsipainojen mukaan, päälikkeet pysyvät", () => {
    const items = [
      { slug: "askelkyykky", weightKg: 14 },
      { slug: "kasipainopenkki", weightKg: 16 },
      { slug: "hauiskaanto", weightKg: 8 },
      { slug: "lankku", weightKg: null },
      { slug: "vipunosto-sivulle", weightKg: 4 },
      { slug: "ojentajapunnerrus-paan-yli", weightKg: 12 },
    ];
    expect(mainCount(items)).toBe(2);
    expect(orderForDumbbells(items).map((i) => i.slug)).toEqual([
      "askelkyykky",
      "kasipainopenkki",
      "ojentajapunnerrus-paan-yli",
      "lankku",
      "hauiskaanto",
      "vipunosto-sivulle",
    ]);
  });
});

describe("aikabudjetti (#42)", () => {
  const day = [
    { slug: "askelkyykky", sets: 3, repsMin: 8, repsMax: 12, restSec: 120 },
    { slug: "kasipainopenkki", sets: 3, repsMin: 8, repsMax: 12, restSec: 120 },
    { slug: "hauiskaanto", sets: 3, repsMin: 10, repsMax: 15, restSec: 75 },
    { slug: "vipunosto-sivulle", sets: 3, repsMin: 10, repsMax: 15, restSec: 75 },
    { slug: "lankku", sets: 3, repsMin: 30, repsMax: 60, restSec: 60 },
  ];

  it("arvioi keston", () => {
    expect(estimateMinutes(day)).toBeGreaterThan(25);
    expect(estimateMinutes(day)).toBeLessThan(45);
  });

  it("karsii ensin apuliikkeiden sarjoja, sitten apuliikkeitä; päälikkeet pysyvät", () => {
    expect(fitToBudget(day, null).shortened).toBe(false);
    expect(fitToBudget(day, 60)).toMatchObject({ shortened: false });
    const mid = fitToBudget(day, 30);
    expect(mid.shortened).toBe(true);
    // Apuliikkeet ensin kahteen sarjaan, sitten viimeinen apuliike pois.
    expect(mid.items.map((i) => i.sets)).toEqual([3, 3, 2, 2]);
    expect(estimateMinutes(mid.items)).toBeLessThanOrEqual(30);
    const short = fitToBudget(day, 10);
    expect(short.items.map((i) => i.slug)).toEqual(["askelkyykky", "kasipainopenkki"]);
    expect(short.items.every((i) => i.sets === 3)).toBe(true);
  });

  it("lyhennetyn treenin puuttuva sarja ei estä nousua", () => {
    const two = sets(2, 12, 10);
    expect(suggest("hauiskaanto", t, [two], { inventory: home }).advice).toBe("pida");
    expect(suggest("hauiskaanto", t, [two], { inventory: home, sessions: [{ date: "2026-12-01", shortened: true }] }).advice).toBe("nosta");
  });
});

describe("kehon tavoite (#54)", () => {
  it("pudotus vähentää apuliikkeiden sarjoja noin 20 %, päälikkeet ennallaan", () => {
    expect(goalSetCounts([3, 3, 3, 3, 3], 2, "pudotus")).toEqual([3, 3, 3, 2, 2]);
    expect(goalSetCounts([4, 3, 2, 2], 1, "pudotus")).toEqual([4, 2, 2, 2]);
  });
  it("massa lisää, ylläpito ei muuta", () => {
    expect(goalSetCounts([3, 3, 3, 3, 3], 2, "massa")).toEqual([3, 3, 4, 4, 3]);
    expect(goalSetCounts([3, 3, 3], 1, "yllapito")).toEqual([3, 3, 3]);
    expect(goalSetCounts([3, 3, 3], 1, null)).toEqual([3, 3, 3]);
  });
});
