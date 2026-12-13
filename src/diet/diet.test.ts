import { describe, expect, it } from "vitest";
import { bmr, calcTargets, cycleTargets, isComplete, suggestActivity, suggestGoal, EMPTY_PROFILE, MEALS_PER_DAY, RHYTHMS, SEXES, SLOTS, type CompleteProfile } from "./calc";
import { oneOf } from "../parse";
import { GOALS, type Goal } from "../training/generator";
import { ALLERGENS, FOODS, builtinFood, macrosFor, searchFoods } from "./foods";
import { fineliFoods, type FineliData } from "./fineli";
import fineliData from "../data/fineli.json";
import { MEALS, mealByKey } from "./meals";
import { amountLabel, candidatesFor, filterEffect, mealIsVeg, planDay, potMacros, roundGrams, shoppingAmountLabel, shoppingList, type BatchContext, type DayPlan } from "./planner";
import { DEFAULT_HOUSEHOLD, parseHousehold, serializeHousehold, type Household } from "./household";
import { NO_FILTER, adaptMeal, excludedBy, parseFilter, serializeFilter, substituteFor, swapLabels, type FoodFilter } from "./filter";
import { adaptiveChange, estimateExpenditure, movingAverage, suggestAdjustment, weeklyTrend, type WeightEntry } from "./weight";
import { addDays } from "../training/dates";

const leevi: CompleteProfile = {
  ...EMPTY_PROFILE,
  sex: "mies",
  birthYear: 1996,
  heightCm: 180,
  weightKg: 80,
  activity: 1.55,
  goal: "yllapito",
};

describe("laskuri", () => {
  it("Mifflin–St Jeor", () => {
    expect(bmr("mies", 80, 180, 30)).toBe(1780);
    expect(bmr("nainen", 60, 165, 25)).toBeCloseTo(1345.25);
  });

  it("kokonaiskulutus ja tavoitteet", () => {
    const t = calcTargets(leevi, 2026);
    expect(t.bmr).toBe(1780);
    expect(t.tdee).toBe(2759);
    expect(t.kcal).toBe(2760);
    expect(t.protein).toBe(128);
    expect(calcTargets({ ...leevi, goal: "pudotus" }, 2026).kcal).toBe(2260);
    expect(calcTargets({ ...leevi, goal: "massa" }, 2026).kcal).toBe(3060);
  });

  it("makrot täyttävät kalorit", () => {
    for (const goal of ["pudotus", "yllapito", "massa"] as const) {
      const t = calcTargets({ ...leevi, goal }, 2026);
      const kcal = t.protein * 4 + t.carbs * 4 + t.fat * 9;
      expect(Math.abs(kcal - t.kcal)).toBeLessThan(10);
    }
  });

  it("omat makroasetukset ja korjaus", () => {
    const t = calcTargets({ ...leevi, proteinPerKg: 2.2, fatPct: 35, kcalAdjust: -200 }, 2026);
    expect(t.kcal).toBe(2560);
    expect(t.protein).toBe(176);
    expect(t.fat).toBe(Math.round((2560 * 0.35) / 9));
  });

  it("kalorit eivät mene turvarajan alle", () => {
    const t = calcTargets({ ...leevi, sex: "nainen", weightKg: 48, heightCm: 155, birthYear: 1960, activity: 1.2, goal: "pudotus" }, 2026);
    expect(t.kcal).toBe(1200);
    expect(t.minApplied).toBe(true);
    expect(t.carbs).toBeGreaterThanOrEqual(0);
  });

  it("tavoiteltu muutosvauhti", () => {
    expect(calcTargets({ ...leevi, goal: "pudotus" }, 2026).rate).toBeCloseTo(-0.45);
    expect(calcTargets({ ...leevi, goal: "massa" }, 2026).rate).toBeCloseTo(0.25);
    expect(calcTargets(leevi, 2026).rate).toBe(0);
  });

  it("oletukset treeniohjelmasta", () => {
    expect(suggestActivity(0)).toBe(1.2);
    expect(suggestActivity(3)).toBe(1.375);
    expect(suggestActivity(4)).toBe(1.55);
    expect(suggestActivity(6)).toBe(1.725);
    expect(suggestGoal("lihasmassa", 23)).toBe("massa");
    expect(suggestGoal("lihasmassa", 29)).toBe("pudotus");
    expect(suggestGoal("voima", 23)).toBe("yllapito");
    expect(suggestGoal(null, null)).toBe("yllapito");
  });

  it("profiilin täydellisyys", () => {
    expect(isComplete(EMPTY_PROFILE)).toBe(false);
    expect(isComplete(leevi)).toBe(true);
  });
});

describe("elintarvikkeet ja ateriat", () => {
  it("avaimet ovat yksilöllisiä ja arvot järkeviä", () => {
    expect(new Set(FOODS.map((f) => f.key)).size).toBe(FOODS.length);
    for (const f of FOODS) {
      const fromMacros = f.protein * 4 + f.carbs * 4 + f.fat * 9;
      // Kuitu ja pyöristys selittävät pienen eron ilmoitettuun energiaan.
      expect(Math.abs(fromMacros - f.kcal), f.name).toBeLessThan(Math.max(25, f.kcal * 0.15));
    }
  });

  it("ateriapankin elintarvikkeet löytyvät ja jokaiselle aterialle on vaihtoehtoja", () => {
    expect(new Set(MEALS.map((m) => m.key)).size).toBe(MEALS.length);
    for (const m of MEALS) for (const [k] of m.items) expect(builtinFood(k), `${m.key}: ${k}`).toBeDefined();
    for (const r of RHYTHMS[5]) {
      expect(candidatesFor(r.slot, "kaikkiruokainen").length).toBeGreaterThanOrEqual(4);
      expect(candidatesFor(r.slot, "kasvis").length).toBeGreaterThanOrEqual(3);
    }
  });

  it("haku ja määrät", () => {
    expect(searchFoods(FOODS, "rahka")[0].key).toBe("rahka");
    expect(macrosFor(builtinFood("kananmuna")!, 120).protein).toBeCloseTo(15);
    expect(roundGrams(builtinFood("kananmuna")!, 100)).toBe(120);
    expect(roundGrams(builtinFood("riisi")!, 233)).toBe(230);
    expect(roundGrams(builtinFood("rypsioljy")!, 7.4)).toBe(7);
    expect(amountLabel(builtinFood("kananmuna")!, 120)).toBe("2 kpl (120 g)");
  });
});

describe("ateriasuunnitelma", () => {
  const t = calcTargets(leevi, 2026);

  it("osuu kaloritavoitteeseen ja proteiini riittää", () => {
    for (let i = 0; i < 14; i++) {
      const date = addDays("2026-12-14", i);
      for (const goal of ["pudotus", "yllapito", "massa"] as const) {
        const tt = calcTargets({ ...leevi, goal }, 2026);
        for (const meals of [3, 4, 5] as const) {
          const p = planDay(date, tt, meals, "kaikkiruokainen");
          expect(p.meals).toHaveLength(meals);
          expect(Math.abs(p.totals.kcal - tt.kcal) / tt.kcal, `${date} ${goal} ${meals}`).toBeLessThan(0.06);
          expect(p.totals.protein, `${date} ${goal} ${meals}`).toBeGreaterThan(tt.protein * 0.75);
        }
      }
    }
  });

  it("toimii myös pienellä kaloritavoitteella", () => {
    const small = calcTargets({ ...leevi, sex: "nainen", weightKg: 58, heightCm: 163, goal: "pudotus", activity: 1.375 }, 2026);
    const p = planDay("2026-12-14", small, 4, "kaikkiruokainen");
    expect(Math.abs(p.totals.kcal - small.kcal) / small.kcal).toBeLessThan(0.08);
  });

  it("on sama samalle päivälle ja vaihtelee päivittäin", () => {
    const a = planDay("2026-12-14", t, 4, "kaikkiruokainen");
    const b = planDay("2026-12-14", t, 4, "kaikkiruokainen");
    expect(a.meals.map((m) => m.meal.key)).toEqual(b.meals.map((m) => m.meal.key));
    const week = Array.from({ length: 7 }, (_, i) => planDay(addDays("2026-12-14", i), t, 4, "kaikkiruokainen"));
    expect(new Set(week.map((p) => p.meals[1].meal.key)).size).toBeGreaterThanOrEqual(4);
    expect(new Set(week.map((p) => p.meals.map((m) => m.meal.key).join())).size).toBe(7);
    // Sama ruoka ei toistu peräkkäisinä päivinä saman viikon aikana.
    for (let i = 1; i < 7; i++) {
      for (const m of week[i].meals) expect(week[i - 1].meals.map((x) => x.meal.key)).not.toContain(m.meal.key);
    }
    // Lounas ja päivällinen eivät ole samana päivänä sama ruoka.
    for (const p of week) expect(p.meals[1].meal.key).not.toBe(p.meals[3].meal.key);
  });

  it("kasvisruokavalio ei sisällä lihaa eikä kalaa", () => {
    for (let i = 0; i < 7; i++) {
      const p = planDay(addDays("2026-12-14", i), t, 5, "kasvis");
      for (const m of p.meals) expect(mealIsVeg(m.meal), m.meal.key).toBe(true);
    }
  });

  it("käyttäjän vaihtama ateria pysyy", () => {
    const p = planDay("2026-12-14", t, 4, "kaikkiruokainen", { lounas: "kalakeitto" });
    expect(p.meals[1].meal.key).toBe("kalakeitto");
    expect(p.meals[1].chosen).toBe(true);
    // Lihaa sisältävä valinta ei kelpaa kasvisruokavalioon.
    expect(planDay("2026-12-14", t, 4, "kasvis", { lounas: "kalakeitto" }).meals[1].meal.key).not.toBe("kalakeitto");
  });

  it("ostoslista laskee viikon määrät yhteen", () => {
    const week = Array.from({ length: 7 }, (_, i) => planDay(addDays("2026-12-14", i), t, 4, "kaikkiruokainen"));
    const list = shoppingList(week);
    const total = list.reduce((s, x) => s + x.grams, 0);
    const fromPlans = week.flatMap((p) => p.meals.flatMap((m) => m.items)).reduce((s, x) => s + x.grams, 0);
    expect(total).toBe(fromPlans);
    expect(new Set(list.map((x) => x.food.key)).size).toBe(list.length);
  });
});

describe("painonseuranta", () => {
  const series = (start: string, kgs: number[]): WeightEntry[] => kgs.map((kg, i) => ({ date: addDays(start, i * 2), kg }));

  it("liukuva keskiarvo", () => {
    const e = [
      { date: "2026-12-01", kg: 80 },
      { date: "2026-12-03", kg: 81 },
      { date: "2026-12-10", kg: 79 },
    ];
    expect(movingAverage(e)).toEqual([80, 80.5, 79]);
  });

  it("trendi kg/viikko", () => {
    const e = series("2026-12-01", [80, 79.86, 79.71, 79.57, 79.43, 79.29, 79.14, 79, 78.86, 78.71]); // -0,5 kg/vk
    expect(weeklyTrend(e, "2026-12-19")).toBeCloseTo(-0.5, 1);
    expect(weeklyTrend(e.slice(0, 3), "2026-12-05")).toBeNull();
  });

  it("korjausehdotus", () => {
    // Pudotus liian nopeaa: lisää kaloreita
    expect(suggestAdjustment(-1.0, -0.45, 0, null, "2026-12-20")?.delta).toBe(250);
    // Paino ei laske: vähennä
    expect(suggestAdjustment(0, -0.45, 0, null, "2026-12-20")?.delta).toBe(-250);
    // Lähellä tavoitetta: ei muutosta
    expect(suggestAdjustment(-0.4, -0.45, 0, null, "2026-12-20")).toBeNull();
    // Edellinen korjaus on liian tuore
    expect(suggestAdjustment(0, -0.45, -250, "2026-12-15", "2026-12-20")).toBeNull();
    // Kokonaisraja
    expect(suggestAdjustment(0, -0.45, -500, "2026-11-01", "2026-12-20")?.delta).toBe(-100);
  });
});

describe("vakioarvot", () => {
  it("oneOf hyväksyy vain listan arvot", () => {
    expect(oneOf(SEXES, "mies")).toBe("mies");
    expect(oneOf(SEXES, "Mies")).toBeNull();
    expect(oneOf(SEXES, null)).toBeNull();
    expect(oneOf(SEXES, undefined)).toBeNull();
    expect(oneOf(MEALS_PER_DAY, 4)).toBe(4);
    expect(oneOf(MEALS_PER_DAY, 6)).toBeNull();
    expect(oneOf(MEALS_PER_DAY, "4")).toBeNull();
    expect(oneOf(SLOTS, "brunssi")).toBeNull();
    expect(oneOf(GOALS, "voima")).toBe("voima");
  });

  it("suggestGoal toimii tietokannasta tarkistetulla treenitavoitteella", () => {
    const goal: Goal | null = oneOf(GOALS, "lihasmassa");
    expect(suggestGoal(goal, 22)).toBe("massa");
    expect(suggestGoal(oneOf(GOALS, "vanha-tavoite"), 22)).toBe("yllapito");
  });
});

describe("Fineli", () => {
  const fineli = fineliFoods(fineliData as FineliData);
  const all = [...FOODS, ...fineli];

  it("aineistossa on tuhansia elintarvikkeita järkevin arvoin", () => {
    expect(fineli.length).toBeGreaterThan(3000);
    for (const f of fineli) {
      expect(f.key.startsWith("fineli:")).toBe(true);
      expect(f.kcal).toBeGreaterThanOrEqual(0);
      expect(f.protein + f.carbs + f.fat).toBeLessThanOrEqual(101);
    }
  });

  it("avaimet eivät törmää sisäänrakennettuihin", () => {
    expect(new Set(all.map((f) => f.key)).size).toBe(all.length);
  });

  it("muuntaa rivin elintarvikkeeksi", () => {
    const [f] = fineliFoods({
      source: "testi",
      license: "CC BY 4.0",
      categories: ["viljat", "maito"],
      foods: [[123, "Kananmuna, keitetty", 143, 12.5, 0.3, 10.3, 1, 1, 55, 1]],
    });
    expect(f).toMatchObject({ key: "fineli:123", category: "maito", veg: true, countable: true, portion: { g: 55, name: "kpl" } });
  });

  it("haku pysyy nopeana ja sisäänrakennetut tulevat ensin", () => {
    const t = performance.now();
    for (const q of ["k", "ka", "kau", "kaura", "kaurapuuro", "kaurapuuro vesi"]) searchFoods(all, q);
    expect(performance.now() - t).toBeLessThan(200);
    expect(searchFoods(all, "rahka")[0].key).toBe("rahka");
    expect(searchFoods(all, "kaurapuuro vesi").some((f) => f.source === "fineli")).toBe(true);
  });
});

describe("mukautuva kaloritavoite (#52)", () => {
  const today = "2026-12-29";
  const days = (n: number, from: string) => Array.from({ length: n }, (_, i) => addDays(from, i));

  it("laskee todellisen kulutuksen syödyistä kaloreista ja painon trendistä", () => {
    // 28 päivää, 2500 kcal/vrk, paino laskee 0,5 kg/vk -> kulutus 2500 + 0,5 × 7700 / 7 = 3050
    const start = addDays(today, -28);
    const kcal = new Map(days(28, start).map((d) => [d, 2500]));
    const weights = days(28, start).map((d, i) => ({ date: d, kg: 90 - (0.5 / 7) * i }));
    const e = estimateExpenditure(weights, kcal, today)!;
    expect(e.tdee).toBe(3050);
    expect(e.loggedDays).toBe(28);
  });

  it("puuttuvat ja vajaat päivät jäävät pois keskiarvosta", () => {
    const start = addDays(today, -28);
    const kcal = new Map(days(28, start).filter((_, i) => i % 2 === 0).map((d) => [d, 2400]));
    kcal.set(addDays(start, 1), 300); // vajaa kirjaus
    const weights = days(28, start).map((d) => ({ date: d, kg: 80 }));
    const e = estimateExpenditure(weights, kcal, today)!;
    expect(e.intake).toBe(2400);
    expect(e.tdee).toBe(2400);
    expect(e.loggedDays).toBe(14);
  });

  it("vaatii vähintään kahden viikon kirjaukset", () => {
    const kcal = new Map(days(9, addDays(today, -9)).map((d) => [d, 2500]));
    const weights = days(20, addDays(today, -20)).map((d) => ({ date: d, kg: 80 }));
    expect(estimateExpenditure(weights, kcal, today)).toBeNull();
  });

  it("uusi tavoite = todellinen kulutus + tavoitteen ero, kahden viikon välein", () => {
    const p: CompleteProfile = { ...EMPTY_PROFILE, sex: "mies", birthYear: 1990, heightCm: 180, weightKg: 85, activity: 1.375, goal: "yllapito" };
    const exp = { tdee: 3000, intake: 3000, trend: 0, loggedDays: 20 };
    const c = adaptiveChange(exp, p, today)!;
    expect(Math.abs(c.to - 3000)).toBeLessThanOrEqual(10);
    expect(adaptiveChange(exp, { ...p, adjustedOn: addDays(today, -5) }, today)).toBeNull();
    expect(adaptiveChange({ ...exp, tdee: calcTargets(p).tdee }, p, today)).toBeNull();
  });
});

describe("treeni- ja lepopäivän tavoitteet (#53)", () => {
  const t = calcTargets(leevi);
  it("viikon energia pysyy samana ja proteiini ei muutu", () => {
    const train = cycleTargets(t, true, 3, 1500);
    const rest = cycleTargets(t, false, 3, 1500);
    expect(train.kcal).toBeGreaterThan(t.kcal);
    expect(rest.kcal).toBeLessThan(t.kcal);
    expect(Math.abs(3 * train.kcal + 4 * rest.kcal - 7 * t.kcal)).toBeLessThanOrEqual(40);
    expect(train.protein).toBe(t.protein);
    expect(rest.fat).toBe(t.fat);
    expect(train.carbs - rest.carbs).toBeGreaterThan(0);
  });
  it("ei jaksota ilman treenipäiviä", () => {
    expect(cycleTargets(t, true, 0)).toBe(t);
  });
});

describe("ruokarajoitukset", () => {
  const t = calcTargets(leevi, 2026);
  const week = (f: FoodFilter, style: "kaikkiruokainen" | "kasvis" = "kaikkiruokainen", meals: 3 | 4 | 5 = 4) =>
    Array.from({ length: 14 }, (_, i) => planDay(addDays("2026-12-14", i), t, meals, style, {}, f));
  const foodsIn = (plans: ReturnType<typeof week>) => plans.flatMap((p) => p.meals.flatMap((m) => m.items.map((it) => it.food)));

  it("asetus luetaan turvallisesti", () => {
    expect(parseFilter(null)).toEqual(NO_FILTER);
    expect(parseFilter("rikki")).toEqual(NO_FILTER);
    const f: FoodFilter = { avoidPricey: true, allergens: ["maito"], foods: ["banaani"] };
    expect(parseFilter(serializeFilter(f))).toEqual(f);
    expect(parseFilter('{"allergens":["maito","tuntematon"],"foods":["banaani","ei-ole"]}')).toEqual({ avoidPricey: false, allergens: ["maito"], foods: ["banaani"] });
  });

  it("korvausryhmät ja merkinnät viittaavat olemassa oleviin ruokiin", () => {
    expect(FOODS.filter((f) => f.pricey).map((f) => f.key)).toContain("nautapihvi");
    expect(builtinFood("kaurajuoma")!.allergens).not.toContain("maito");
    expect(builtinFood("rahka")!.allergens).toContain("maito");
    // Jokaisella ryhmällä on vähintään kaksi jäsentä, muuten ryhmä on kirjoitusvirhe.
    const groups = new Map<string, number>();
    for (const f of FOODS) if (f.group !== f.key) groups.set(f.group!, (groups.get(f.group!) ?? 0) + 1);
    for (const [g, n] of groups) expect(n, g).toBeGreaterThanOrEqual(2);
  });

  it("kalliit ruoat korvataan edullisemmilla", () => {
    const f: FoodFilter = { ...NO_FILTER, avoidPricey: true };
    expect(foodsIn(week(f)).some((x) => x.pricey)).toBe(false);
    const pihvi = adaptMeal(mealByKey("pihvi-peruna")!, f)!;
    expect(pihvi.items.map(([k]) => k)).not.toContain("nautapihvi");
    expect(substituteFor(builtinFood("lohi")!, f)?.key).toBe("seiti");
    expect(swapLabels(pihvi)[0]).toMatch(/^Naudan ulkofilee, kypsä → /);
    expect(planDay("2026-12-14", t, 4, "kaikkiruokainen", { paivallinen: "pihvi-peruna" }, f).meals[3].meal.items.map(([k]) => k)).not.toContain("nautapihvi");
  });

  it("poissuljettu ruoka korvataan samankaltaisella", () => {
    const f: FoodFilter = { ...NO_FILTER, foods: ["banaani"] };
    expect(foodsIn(week(f, "kaikkiruokainen", 5)).some((x) => x.key === "banaani")).toBe(false);
    const sub = substituteFor(builtinFood("banaani")!, f)!;
    expect(sub.group).toBe(builtinFood("banaani")!.group);
    const smoothie = adaptMeal(mealByKey("smoothie")!, f)!;
    expect(smoothie.swaps).toEqual([{ from: "banaani", to: sub.key }]);
    // Määrä mitoitetaan energian mukaan, joten ateria pysyy suunnilleen saman kokoisena.
    const kcal = (m: typeof smoothie) => m.items.reduce((s, [k, g]) => s + macrosFor(builtinFood(k)!, g).kcal, 0);
    expect(Math.abs(kcal(smoothie) - kcal(mealByKey("smoothie")!)) / kcal(mealByKey("smoothie")!)).toBeLessThan(0.1);
  });

  it("allergeenit pysyvät poissa ja suunnitelma osuu silti tavoitteeseen", () => {
    for (const a of ALLERGENS) {
      const f: FoodFilter = { ...NO_FILTER, allergens: [a] };
      for (const style of ["kaikkiruokainen", "kasvis"] as const) {
        const plans = week(f, style, 4);
        for (const x of foodsIn(plans)) expect(x.allergens, `${a} ${style} ${x.key}`).not.toContain(a);
        for (const p of plans) expect(Math.abs(p.totals.kcal - t.kcal) / t.kcal, `${a} ${style} ${p.date}`).toBeLessThan(0.08);
      }
    }
  });

  it("ateria ilman korvaajaa jää pois, ja rajoitukset yhdistyvät", () => {
    const egg: FoodFilter = { ...NO_FILTER, allergens: ["kananmuna"] };
    expect(adaptMeal(mealByKey("munakas-kinkku")!, egg)).toBeNull();
    expect(candidatesFor("aamupala", "kaikkiruokainen", egg).map((m) => m.key)).not.toContain("munakas-kinkku");
    expect(filterEffect(egg, "kaikkiruokainen").dropped.map((m) => m.key)).toContain("munakas-kinkku");
    // Oma valinta, jota ei voi syödä, korvautuu sovelluksen valinnalla.
    expect(planDay("2026-12-14", t, 4, "kaikkiruokainen", { aamupala: "munakas-kinkku" }, egg).meals[0].meal.key).not.toBe("munakas-kinkku");
    const all: FoodFilter = { avoidPricey: true, allergens: ["maito", "gluteeni"], foods: ["banaani"] };
    for (const r of RHYTHMS[5]) expect(candidatesFor(r.slot, "kaikkiruokainen", all).length, r.slot).toBeGreaterThanOrEqual(2);
    for (const x of foodsIn(week(all, "kaikkiruokainen", 5))) expect(excludedBy(x, all), x.key).toBeNull();
  });
});

describe("satsiruoat (#121)", () => {
  const t = calcTargets(leevi, 2026);
  const monday = "2026-12-14";
  const pair: Household = { members: [{ name: "Nainen", kcal: 2000 }], batch: "molemmat" };
  const ctx = (household: Household, choices: BatchContext["choices"] = new Map()): BatchContext => ({ household, base: t, choices });
  const week = (c: BatchContext, meals: 3 | 4 | 5 = 4, filter: FoodFilter = NO_FILTER, style: "kaikkiruokainen" | "kasvis" = "kaikkiruokainen") =>
    Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((d) => planDay(d, t, meals, style, c.choices.get(d) ?? {}, filter, c));
  const warm = (plans: DayPlan[]) => plans.flatMap((p) => p.meals.filter((m) => m.slot === "lounas" || m.slot === "paivallinen").map((m) => ({ date: p.date, m })));

  it("tähteet tulevat kokkauskerran satsista, ja kokkauksia on harvemmin kuin aterioita", () => {
    for (const meals of [3, 4, 5] as const)
      for (const style of ["kaikkiruokainen", "kasvis"] as const)
        for (const h of [DEFAULT_HOUSEHOLD, pair]) {
          const list = warm(week(ctx(h), meals, NO_FILTER, style));
          const cooks = list.filter((x) => x.m.batch?.cook);
          expect(cooks.length, `${meals} ${style}`).toBeLessThanOrEqual(5);
          expect(list.every((x) => x.m.batch), `${meals} ${style}`).toBe(true);
          let current = list[0].m;
          for (const { m } of list) {
            if (m.batch!.cook) current = m;
            else {
              expect(m.meal.key).toBe(current.meal.key);
              expect(m.batch!.cookDate).toBe(current.batch!.cookDate);
              expect(m.batch!.index).toBeLessThanOrEqual(m.batch!.meals);
            }
          }
          // Samaa ruokaa ei kokata heti uudelleen.
          for (let i = 1; i < cooks.length; i++) expect(cooks[i].m.meal.key).not.toBe(cooks[i - 1].m.meal.key);
        }
  });

  it("riittävyys lasketaan koko talouden tarpeesta", () => {
    // Makaroonilaatikon vuoka on noin 2 600 kcal: yksin se riittää kolmeksi ateriaksi, kahdelle tuplana neljäksi.
    const macaroni = (h: Household) =>
      warm(week(ctx(h, new Map([[monday, { lounas: "makaroonilaatikko" }]]))))[0].m.batch!;
    expect(potMacros(mealByKey("makaroonilaatikko")!).kcal).toBeGreaterThan(2400);
    const alone = macaroni(DEFAULT_HOUSEHOLD);
    const two = macaroni(pair);
    expect(alone.multiplier).toBe(1);
    expect(alone.meals).toBeGreaterThanOrEqual(3);
    expect(two.multiplier).toBe(2);
    expect(two.meals).toBeGreaterThanOrEqual(3);
    expect(two.share).toBeLessThan(alone.share);
    // Vain päivällisillä yksi vuoka riittää kahdelle kahdeksi päiväksi.
    const dinners = warm(week(ctx({ ...pair, batch: "paivallinen" }, new Map([[monday, { paivallinen: "makaroonilaatikko" }]]))));
    expect(dinners.find((x) => x.m.slot === "paivallinen")!.m.batch).toMatchObject({ multiplier: 1, meals: 2 });
    expect(dinners.find((x) => x.m.slot === "lounas")!.m.batch).toBeUndefined();
  });

  it("ostoslistassa satsi on kerran koko talouden määränä", () => {
    const plans = week(ctx(pair, new Map([[monday, { lounas: "makaroonilaatikko" }]])));
    const first = plans[0].meals.find((m) => m.slot === "lounas")!;
    expect(first.shop).toBe(first.batch!.pot);
    for (const { m } of warm(plans)) if (!m.batch!.cook) expect(m.shop).toEqual([]);
    const pasta = (list: { food: { key: string }; grams: number }[]) => list.filter((x) => x.food.key === "pasta").reduce((s, x) => s + x.grams, 0);
    const pots = warm(plans).filter((x) => x.m.batch!.cook).flatMap((x) => x.m.batch!.pot);
    const others = plans.flatMap((p) => p.meals.filter((m) => !m.batch).flatMap((m) => m.shop ?? m.items));
    expect(pasta(shoppingList(plans))).toBe(pasta(pots) + pasta(others));
    // Oma annos on osa satsista, ei koko satsi.
    expect(pasta(first.items)).toBeLessThan(pasta(first.batch!.pot) / 2);
  });

  it("kertaruoka ei kuluta satsia, ja oma satsiruoka aloittaa uuden satsin", () => {
    const base = warm(week(ctx(pair)));
    const leftover = base.find((x) => !x.m.batch!.cook && x.m.batch!.index < x.m.batch!.meals)!;
    // Salaatti tähteen tilalle: satsin tähteet siirtyvät seuraavalle aterialle.
    const lounasDay = base.find((x) => x.m.slot === "lounas" && !x.m.batch!.cook)!;
    const withSalad = warm(week(ctx(pair, new Map([[lounasDay.date, { lounas: "kanasalaatti" }]]))));
    const i = withSalad.findIndex((x) => x.date === lounasDay.date && x.m.slot === "lounas");
    expect(withSalad[i].m.meal.key).toBe("kanasalaatti");
    expect(withSalad[i].m.batch).toBeUndefined();
    expect(withSalad[i].m.shop!.find((x) => x.food.key === "broileri")!.grams).toBeGreaterThan(withSalad[i].m.items.find((x) => x.food.key === "broileri")!.grams);
    expect(withSalad[i + 1].m.meal.key).toBe(lounasDay.m.meal.key);
    // Eri satsiruoka tähteen paikalle alkaa uutena satsina.
    const other = candidatesFor(leftover.m.slot, "kaikkiruokainen").find((m) => m.pot && m.key !== leftover.m.meal.key)!;
    const changed = warm(week(ctx(pair, new Map([[leftover.date, { [leftover.m.slot]: other.key }]]))));
    const j = changed.findIndex((x) => x.date === leftover.date && x.m.slot === leftover.m.slot);
    expect(changed[j].m.batch).toMatchObject({ cook: true });
    expect(changed[j].m.chosen).toBe(true);
    expect(changed[j + 1].m.meal.key).toBe(other.key);
  });

  it("päivä osuu tavoitteeseen, kun satsin annos on kiinteä", () => {
    for (const meals of [4, 5] as const)
      for (const p of week(ctx(pair), meals)) expect(Math.abs(p.totals.kcal - t.kcal) / t.kcal, `${meals} ${p.date}`).toBeLessThan(0.08);
  });

  it("ruokarajoitukset korvaavat ruoat myös satsin reseptissä", () => {
    const f: FoodFilter = { ...NO_FILTER, allergens: ["gluteeni"] };
    const plans = week(ctx(pair), 4, f);
    for (const { m } of warm(plans)) for (const it of m.batch?.pot ?? []) expect(it.food.allergens, it.food.key).not.toContain("gluteeni");
    const adapted = adaptMeal(mealByKey("makaroonilaatikko")!, f)!;
    expect(adapted.pot!.items.map(([k]) => k)).not.toContain("pasta");
  });

  it("ilman satsiruokia suunnitelma on ennallaan", () => {
    const off = week(ctx({ ...pair, batch: "pois" }));
    off.forEach((p, i) => expect(p).toEqual(planDay(addDays(monday, i), t, 4, "kaikkiruokainen")));
  });

  it("pakkaukset ostoslistassa ja talouden asetus", () => {
    expect(shoppingAmountLabel(builtinFood("jauheliha")!, 600)).toBe("2 × rasia 400 g");
    expect(shoppingAmountLabel(builtinFood("pasta")!, 1020)).toBe("1 × pussi 400 g");
    expect(shoppingAmountLabel(builtinFood("pasta")!, 1300)).toBe("2 × pussi 400 g");
    expect(shoppingAmountLabel(builtinFood("banaani")!, 240)).toBe(amountLabel(builtinFood("banaani")!, 240));
    expect(parseHousehold(serializeHousehold(pair))).toEqual(pair);
    expect(parseHousehold("rikki")).toEqual(DEFAULT_HOUSEHOLD);
    expect(parseHousehold('{"members":[{"name":"X","kcal":99999},{"kcal":"a"}],"batch":"outo"}')).toEqual({ members: [{ name: "X", kcal: 6000 }], batch: "molemmat" });
  });
});
