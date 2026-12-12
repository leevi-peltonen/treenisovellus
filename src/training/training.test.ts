import { describe, expect, it } from "vitest";
import { generateProgram, alternativesFor, type ProgramSettings } from "./generator";
import { buildCalendar, nextDayIndex, nextPlanned } from "./schedule";
import { suggest } from "./progression";
import { estimate1RM, findNewRecords, weeklyVolume } from "./stats";
import { EQUIPMENT, isTimed, isWeighted, META, roundWeight } from "./meta";
import { EXERCISES } from "../data/exercises";
import { canDo } from "./meta";

const gym = [...EQUIPMENT];
const base: ProgramSettings = { level: "aloittelija", goal: "lihasmassa", weekdays: [1, 3, 5], equipment: gym };

describe("generateProgram", () => {
  it("aloittelija 3x: koko kroppa A/B", () => {
    const p = generateProgram(base);
    expect(p.days.map((d) => d.name)).toEqual(["Koko keho A", "Koko keho B"]);
    expect(p.days[0].exercises).toHaveLength(5);
    expect(p.days[0].exercises[0].slug).toBe("takakyykky");
  });

  it("valitsee jaon päivien ja tason mukaan", () => {
    expect(generateProgram({ ...base, level: "keskitaso" }).days).toHaveLength(3);
    expect(generateProgram({ ...base, level: "kokenut" }).split).toBe("Push / Pull / Jalat");
    expect(generateProgram({ ...base, weekdays: [1, 2, 4, 5] }).split).toBe("Ylä / Ala");
    expect(generateProgram({ ...base, level: "kokenut", weekdays: [1, 2, 3, 4, 5, 6] }).days).toHaveLength(6);
  });

  it("kokenut tekee enemmän liikkeitä ja sarjoja", () => {
    const p = generateProgram({ ...base, level: "kokenut", weekdays: [1, 2, 4, 5] });
    expect(p.days[0].exercises.length).toBe(7);
    expect(p.days[0].exercises[0].sets).toBe(4);
  });

  it("käyttää vain saatavilla olevia välineitä eikä toista liikettä päivän sisällä", () => {
    for (const equipment of [[], ["Käsipainot"], ["Käsipainot", "Kahvakuula"], gym]) {
      for (const n of [2, 3, 4, 5, 6]) {
        for (const level of ["aloittelija", "keskitaso", "kokenut"] as const) {
          const p = generateProgram({ ...base, level, equipment, weekdays: [1, 2, 3, 4, 5, 6].slice(0, n) });
          for (const d of p.days) {
            expect(d.exercises.length).toBeGreaterThanOrEqual(3);
            const slugs = d.exercises.map((e) => e.slug);
            expect(new Set(slugs).size).toBe(slugs.length);
            for (const s of slugs) expect(canDo(EXERCISES.find((e) => e.slug === s)!, equipment)).toBe(true);
          }
        }
      }
    }
  });

  it("voimatavoite: raskaat perusliikkeet, pitkä lepo", () => {
    const p = generateProgram({ ...base, level: "kokenut", goal: "voima" });
    const first = p.days[0].exercises[0];
    expect([first.repsMin, first.repsMax]).toEqual([3, 6]);
    expect(first.restSec).toBe(180);
  });

  it("yleiskunto lisää loppuun sykeliikkeen", () => {
    const p = generateProgram({ ...base, goal: "yleiskunto" });
    expect(["burpee", "vuorikiipeilija", "kahvakuulaheilautus", "haarahyppy"]).toContain(p.days[0].exercises.at(-1)!.slug);
  });

  it("arvioi aloituspainot kehonpainosta", () => {
    const p = generateProgram({ ...base, bodyweightKg: 80 });
    const squat = p.days[0].exercises.find((e) => e.slug === "takakyykky")!;
    expect(squat.weightKg).toBe(40);
    const noBw = generateProgram(base);
    expect(noBw.days[0].exercises[0].weightKg).toBeNull();
  });

  it("uusi jakso vaihtaa apuliikkeitä mutta ei perusliikkeitä", () => {
    const a = generateProgram({ ...base, level: "keskitaso" });
    const b = generateProgram({ ...base, level: "keskitaso", variation: 1 });
    expect(b.days[0].exercises[0].slug).toBe(a.days[0].exercises[0].slug);
    expect(b.days.flatMap((d) => d.exercises.map((e) => e.slug))).not.toEqual(a.days.flatMap((d) => d.exercises.map((e) => e.slug)));
  });

  it("ehdottaa saman liikemallin vaihtoehtoja", () => {
    expect(alternativesFor("penkkipunnerrus", gym)).toContain("kasipainopenkki");
    expect(alternativesFor("penkkipunnerrus", [])).toEqual(["punnerrus", "dipit"].filter((s) => s !== "dipit"));
  });
});

describe("kalenteri", () => {
  // 2026-12-14 on maanantai
  const input = { weekdays: [1, 3, 5], dayCount: 2, startDate: "2026-12-01", workouts: [], today: "2026-12-14" };

  it("kierrättää päiviä treenipäivinä", () => {
    const cal = buildCalendar(input, "2026-12-14", "2026-12-20");
    expect(cal.filter((d) => d.planned !== null).map((d) => [d.date, d.planned])).toEqual([
      ["2026-12-14", 0],
      ["2026-12-16", 1],
      ["2026-12-18", 0],
    ]);
  });

  it("jatkaa siitä mihin jäätiin ja merkitsee väliin jääneet", () => {
    const workouts = [{ id: 1, date: "2026-12-07", dayIndex: 0 }];
    const cal = buildCalendar({ ...input, workouts }, "2026-12-07", "2026-12-16");
    expect(cal.find((d) => d.date === "2026-12-09")!.missed).toBe(true);
    expect(cal.find((d) => d.date === "2026-12-07")!.missed).toBe(false);
    // Päivä B (1) jäi tekemättä, joten se tulee seuraavaksi.
    expect(cal.find((d) => d.date === "2026-12-14")!.planned).toBe(1);
    expect(nextDayIndex({ dayCount: 2, workouts })).toBe(1);
  });

  it("jos tänään on jo treenattu, suunnitelma alkaa huomisesta", () => {
    const workouts = [{ id: 1, date: "2026-12-14", dayIndex: 0 }];
    expect(nextPlanned({ ...input, workouts })).toEqual({ date: "2026-12-16", dayIndex: 1 });
  });

  it("lepopäivänä seuraava treeni on seuraava treenipäivä", () => {
    expect(nextPlanned({ ...input, today: "2026-12-15" })).toEqual({ date: "2026-12-16", dayIndex: 0 });
  });
});

describe("progressio", () => {
  const t = { sets: 3, repsMin: 8, repsMax: 12, weightKg: 40 };

  it("ensimmäinen kerta käyttää ohjelman painoa", () => {
    const s = suggest("takakyykky", t, []);
    expect(s.advice).toBe("aloitus");
    expect(s.sets).toEqual([{ reps: 8, weightKg: 40 }, { reps: 8, weightKg: 40 }, { reps: 8, weightKg: 40 }]);
  });

  it("nostaa painoa, kun kaikki sarjat menevät ylärajaan", () => {
    const s = suggest("takakyykky", t, [[{ reps: 12, weightKg: 50 }, { reps: 12, weightKg: 50 }, { reps: 12, weightKg: 50 }]]);
    expect(s.advice).toBe("nosta");
    expect(s.sets[0]).toEqual({ reps: 8, weightKg: 52.5 });
    const db = suggest("hauiskaanto", t, [[{ reps: 12, weightKg: 10 }, { reps: 12, weightKg: 10 }, { reps: 12, weightKg: 10 }]]);
    expect(db.sets[0].weightKg).toBe(12);
  });

  it("pitää painon ja lisää toiston", () => {
    const s = suggest("takakyykky", t, [[{ reps: 12, weightKg: 50 }, { reps: 10, weightKg: 50 }, { reps: 9, weightKg: 50 }]]);
    expect(s.advice).toBe("pida");
    expect(s.sets.map((x) => x.reps)).toEqual([12, 11, 10]);
    expect(s.sets[0].weightKg).toBe(50);
  });

  it("keventää, kun alaraja jää kahdesti vajaaksi", () => {
    const bad = [{ reps: 6, weightKg: 60 }, { reps: 5, weightKg: 60 }, { reps: 5, weightKg: 60 }];
    expect(suggest("takakyykky", t, [bad]).advice).toBe("pida");
    const s = suggest("takakyykky", t, [bad, bad]);
    expect(s.advice).toBe("kevenna");
    expect(s.sets[0].weightKg).toBe(55);
  });

  it("kehonpaino- ja aikaliikkeissä toistot ja sekunnit nousevat", () => {
    expect(suggest("punnerrus", { ...t, weightKg: null }, [[{ reps: 15, weightKg: null }]]).sets[0].reps).toBe(16);
    expect(suggest("lankku", { sets: 2, repsMin: 20, repsMax: 40, weightKg: null }, [[{ reps: 30, weightKg: null }]]).sets[0].reps).toBe(35);
  });
});

describe("tilastot", () => {
  it("laskee 1RM:n, volyymin ja ennätykset", () => {
    expect(estimate1RM(100, 1)).toBe(100);
    expect(Math.round(estimate1RM(100, 10))).toBe(133);
    const prev = [{ workoutId: 1, date: "2026-12-07", slug: "takakyykky", reps: 8, weightKg: 60 }];
    const cur = [{ workoutId: 2, date: "2026-12-14", slug: "takakyykky", reps: 8, weightKg: 62.5 }];
    expect(findNewRecords(prev, cur)).toEqual([{ slug: "takakyykky", kind: "paino", value: 62.5, previous: 60 }]);
    expect(weeklyVolume([...prev, ...cur]).get("2026-12-14")).toBe(500);
  });
});

describe("liikkeiden luokittelu", () => {
  it("isWeighted erottaa lisäpainolliset liikkeet kehonpainoliikkeistä", () => {
    expect(isWeighted("takakyykky")).toBe(true);
    expect(isWeighted("hauiskaanto")).toBe(true);
    expect(isWeighted("kahvakuulaheilautus")).toBe(true);
    expect(isWeighted("punnerrus")).toBe(false);
    expect(isWeighted("tuntematon-liike")).toBe(false);
  });

  it("isTimed tunnistaa aikaliikkeet", () => {
    expect(isTimed("lankku")).toBe(true);
    expect(isTimed("punnerrus")).toBe(false);
    expect(isTimed("takakyykky")).toBe(false);
  });

  it("roundWeight pyöristää kuormatyypin askeleeseen ja alarajaan", () => {
    // levytanko: 2,5 kg askel, vähintään tyhjä tanko
    expect(roundWeight("takakyykky", 61.2)).toBe(60);
    expect(roundWeight("takakyykky", 63.5)).toBe(62.5);
    expect(roundWeight("takakyykky", 10)).toBe(20);
    // käsipainot: 2 kg askel, vipunostoissa 1 kg
    expect(roundWeight("hauiskaanto", 11.2)).toBe(12);
    expect(roundWeight("hauiskaanto", 0.4)).toBe(2);
    expect(roundWeight("vipunosto-sivulle", 4.4)).toBe(4);
    expect(roundWeight("vipunosto-sivulle", 0.2)).toBe(1);
    // kahvakuula: 4 kg askel, vähintään 8 kg
    expect(roundWeight("kahvakuulaheilautus", 17)).toBe(16);
    expect(roundWeight("kahvakuulaheilautus", 3)).toBe(8);
    // kehonpaino (lisäpaino liivissä tms.): puolen kilon tarkkuus
    expect(roundWeight("punnerrus", 7.3)).toBe(7.5);
  });

  it("roundWeight toimii kuten ennen kaikilla liikepankin liikkeillä", () => {
    // Vanha toteutus, jossa askeleet oli kirjoitettu suoraan funktioon.
    const old = (slug: string, kg: number) => {
      const m = META[slug];
      if (m.load === "levytanko") return Math.max(20, Math.round(kg / 2.5) * 2.5);
      if (m.load === "kahvakuula") return Math.max(8, Math.round(kg / 4) * 4);
      if (m.load === "kasipaino") {
        const step = m.step >= 2 ? 2 : 1;
        return Math.max(step === 2 ? 2 : 1, Math.round(kg / step) * step);
      }
      return Math.round(kg * 2) / 2;
    };
    for (const slug of Object.keys(META)) {
      for (let kg = 0; kg <= 150; kg += 0.7) expect(roundWeight(slug, kg)).toBe(old(slug, kg));
    }
  });
});
