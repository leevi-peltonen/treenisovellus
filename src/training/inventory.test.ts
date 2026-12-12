import { describe, expect, it } from "vitest";
import { HOME_INVENTORY, availableWeights, dumbbellWeights, nextWeightUp, parseInventory, platesPerSide, type Inventory } from "./inventory";
import { metaFor, roundWeight } from "./meta";
import { capReps, suggest, EXTRA_SETS } from "./progression";
import { estimateStartWeight, generateProgram } from "./generator";

const home: Inventory = { ...HOME_INVENTORY, dumbbell: { kind: "valitsin", min: 2, max: 20, step: 2 }, kettlebells: [5] };
const plates: Inventory = { ...home, dumbbell: { kind: "levyt", handleKg: 2, platePairs: [5, 2.5, 1.25] } };
const sets = (n: number, reps: number, weightKg: number | null) => Array.from({ length: n }, () => ({ reps, weightKg }));

describe("välinevarasto", () => {
  it("valitsinkäsipainojen painot", () => {
    expect(dumbbellWeights(home.dumbbell)).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
  });

  it("levykäsipainot: tanko + levyparit", () => {
    expect(dumbbellWeights(plates.dumbbell)).toEqual([2, 4.5, 7, 9.5, 12, 14.5, 17, 19.5]);
    expect(platesPerSide(plates.dumbbell, 9.5)).toEqual([2.5, 1.25]);
    expect(platesPerSide(plates.dumbbell, 10)).toBeNull();
  });

  it("roundWeight pyöristää omiin painoihin", () => {
    // Ilman varastoa kahvakuula pyöristyy vanhaan tapaan vähintään 8 kg:aan.
    expect(roundWeight("kahvakuulaheilautus", 16)).toBe(16);
    expect(roundWeight("kahvakuulaheilautus", 16, home)).toBe(5);
    expect(roundWeight("hauiskaanto", 11, home)).toBe(10);
    expect(roundWeight("hauiskaanto", 40, home)).toBe(20);
    expect(roundWeight("hauiskaanto", 10.6, plates)).toBe(9.5);
  });

  it("aloituspainot ja ohjelma omilla välineillä", () => {
    const s = { level: "keskitaso", goal: "lihasmassa", bodyweightKg: 80, sex: "mies", inventory: home } as const;
    expect(estimateStartWeight("sumokyykky", s)).toBe(5);
    const p = generateProgram({ ...s, weekdays: [1, 3, 5], equipment: home.items });
    for (const d of p.days)
      for (const e of d.exercises) {
        if (e.weightKg !== null) expect(availableWeights(metaFor(e.slug).load, home)).toContain(e.weightKg);
      }
  });

  it("tallennetun varaston luku sietää vajaan datan", () => {
    expect(parseInventory(null)).toBeNull();
    expect(parseInventory("rikki")).toBeNull();
    const inv = parseInventory(JSON.stringify({ kettlebells: [5, "x", 8] }))!;
    expect(inv.kettlebells).toEqual([5, 8]);
    expect(inv.items).toEqual(HOME_INVENTORY.items);
  });
});

describe("progressio omilla painoilla", () => {
  const t = { sets: 3, repsMin: 8, repsMax: 12, weightKg: null };

  it("nousee seuraavaan omaan painoon", () => {
    const s = suggest("hauiskaanto", t, [sets(3, 12, 10)], { inventory: plates });
    expect(s.advice).toBe("nosta");
    expect(s.sets[0].weightKg).toBe(12);
    expect(nextWeightUp(dumbbellWeights(plates.dumbbell), 19.5)).toBeNull();
  });

  it("maksimipainossa toistot nousevat ylärajan yli", () => {
    const s = suggest("hauiskaanto", t, [sets(3, 12, 20)], { inventory: home });
    expect(s.advice).toBe("lisaa-toistoja");
    expect(s.sets.every((x) => x.weightKg === 20 && x.reps === 13)).toBe(true);
    expect(s.note).toContain("suurin paino");
  });

  it("kun toistot ovat täynnä, tulee lisäsarja ja lopulta tempo", () => {
    const cap = capReps(12);
    const more = suggest("hauiskaanto", t, [sets(3, cap, 20)], { inventory: home });
    expect(more.sets).toHaveLength(4);
    expect(more.note).toContain("lisätään sarja");
    const tempo = suggest("hauiskaanto", t, [sets(3 + EXTRA_SETS, cap, 20)], { inventory: home });
    expect(tempo.sets).toHaveLength(3 + EXTRA_SETS);
    expect(tempo.note).toContain("laskuvaihe");
    expect(tempo.tempo).toBe("3-1-1-0");
  });

  it("lisäsarjan jälkeen toistot nousevat taas ylärajasta", () => {
    const s = suggest("hauiskaanto", t, [sets(4, 12, 20)], { inventory: home });
    expect(s.sets).toHaveLength(4);
    expect(s.sets[0].reps).toBe(13);
  });

  it("kiinteä 5 kg kahvakuula: paino ei nouse, toistot nousevat", () => {
    const kb = { sets: 3, repsMin: 12, repsMax: 15, weightKg: 5 };
    const first = suggest("kahvakuulaheilautus", { ...kb, weightKg: 16 }, [], { inventory: home });
    expect(first.sets[0].weightKg).toBe(5);
    const s = suggest("kahvakuulaheilautus", kb, [sets(3, 15, 5)], { inventory: home });
    expect(s.advice).toBe("lisaa-toistoja");
    expect(s.sets[0]).toEqual({ reps: 16, weightKg: 5 });
    expect(s.note).toContain("Kiinteä");
    const mid = suggest("kahvakuulaheilautus", kb, [[{ reps: 18, weightKg: 5 }, { reps: 16, weightKg: 5 }, { reps: 14, weightKg: 5 }]], { inventory: home });
    expect(mid.sets.map((x) => x.reps)).toEqual([19, 17, 15]);
    expect(mid.sets.every((x) => x.weightKg === 5)).toBe(true);
  });

  it("keventää omaan kevyempään painoon tai pitää painon, jos kevyempää ei ole", () => {
    const bad = [{ reps: 6, weightKg: 12 }, { reps: 5, weightKg: 12 }, { reps: 5, weightKg: 12 }];
    const s = suggest("hauiskaanto", t, [bad, bad], { inventory: home });
    expect(s.advice).toBe("kevenna");
    expect(s.sets[0].weightKg).toBe(10);
    const badKb = sets(3, 5, 5);
    const kb = suggest("kahvakuulaheilautus", { sets: 3, repsMin: 12, repsMax: 15, weightKg: 5 }, [badKb, badKb], { inventory: home });
    expect(kb.sets[0].weightKg).toBe(5);
    expect(kb.note).toContain("Kevyempää painoa ei ole");
  });
});

describe("kotiliikkeet (#44)", () => {
  it("kotivälineillä ohjelmassa on käsipaino- ja kuminauhaliikkeitä eikä tanko- tai penkkiliikkeitä", () => {
    const p = generateProgram({ level: "keskitaso", goal: "lihasmassa", weekdays: [1, 3, 5], equipment: home.items, inventory: home });
    const slugs = p.days.flatMap((d) => d.exercises.map((e) => e.slug));
    expect(slugs).toContain("goblet-kyykky");
    expect(slugs.some((s) => ["nauhasoutu", "yhden-kaden-soutu"].includes(s))).toBe(true);
    expect(slugs).not.toContain("kasipainopenkki");
    expect(slugs).not.toContain("takakyykky");
  });
});
