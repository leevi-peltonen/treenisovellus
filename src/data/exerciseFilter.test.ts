import { describe, expect, it } from "vitest";
import { EMPTY_FILTER, equipmentOptions, filterExercises, isFilterActive } from "./exerciseFilter";
import { EXERCISES } from "./exercises";

const slugs = (filter: Parameters<typeof filterExercises>[1]) => filterExercises(EXERCISES, filter).map((e) => e.slug);

describe("filterExercises", () => {
  it("näyttää kaikki liikkeet tyhjällä suodattimella", () => {
    expect(filterExercises(EXERCISES, EMPTY_FILTER)).toEqual(EXERCISES);
  });

  it("suodattaa välineen mukaan myös, kun liikkeellä on useita välineitä", () => {
    const bench = slugs({ ...EMPTY_FILTER, equipment: "penkki" });
    expect(bench).toEqual(["penkkipunnerrus", "kasipainopenkki"]);
    expect(slugs({ ...EMPTY_FILTER, equipment: "Levytanko" })).toContain("penkkipunnerrus");
  });

  it("yhdistää haun, lihasryhmän ja välineen", () => {
    expect(slugs({ query: "punnerrus", muscleGroup: "Rinta", equipment: "Käsipainot" })).toEqual(["kasipainopenkki", "lattiapunnerrus"]);
    expect(slugs({ query: "", muscleGroup: "Kädet", equipment: "Levytanko" })).toEqual([]);
  });

  it("hakee nimen, lihasten ja välineiden perusteella kirjainkoosta välittämättä", () => {
    expect(slugs({ ...EMPTY_FILTER, query: "  KYYKKY " })).toContain("takakyykky");
    expect(slugs({ ...EMPTY_FILTER, query: "pohkeet" })).toContain("pohjenousu");
  });
});

describe("equipmentOptions", () => {
  it("listaa jokaisen välineen kerran, ja jokainen löytää liikkeitä", () => {
    const options = equipmentOptions(EXERCISES);
    expect(new Set(options).size).toBe(options.length);
    expect(options).toEqual(expect.arrayContaining(["Kehonpaino", "Levytanko", "Käsipainot", "penkki"]));
    for (const equipment of options) expect(slugs({ ...EMPTY_FILTER, equipment }).length).toBeGreaterThan(0);
  });
});

describe("isFilterActive", () => {
  it("on pois päältä tyhjällä tai pelkkiä välilyöntejä sisältävällä haulla", () => {
    expect(isFilterActive(EMPTY_FILTER)).toBe(false);
    expect(isFilterActive({ ...EMPTY_FILTER, query: "   " })).toBe(false);
  });

  it("on päällä, kun mikä tahansa suodatin on valittu", () => {
    expect(isFilterActive({ ...EMPTY_FILTER, query: "kyykky" })).toBe(true);
    expect(isFilterActive({ ...EMPTY_FILTER, muscleGroup: "Jalat" })).toBe(true);
    expect(isFilterActive({ ...EMPTY_FILTER, equipment: "Kahvakuula" })).toBe(true);
  });
});
