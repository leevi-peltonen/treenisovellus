import { describe, expect, it } from "vitest";
import { groupByMuscle } from "./exerciseGroups";
import { EXERCISES, MUSCLE_GROUPS } from "./exercises";

describe("groupByMuscle", () => {
  it("ryhmittelee kaikki liikkeet lihasryhmien järjestyksessä", () => {
    const groups = groupByMuscle(EXERCISES);
    const order = groups.map((g) => MUSCLE_GROUPS.indexOf(g.muscleGroup));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(groups.flatMap((g) => g.exercises)).toHaveLength(EXERCISES.length);
    for (const g of groups) {
      expect(g.exercises.every((e) => e.muscleGroup === g.muscleGroup)).toBe(true);
    }
  });

  it("jättää tyhjät ryhmät pois ja säilyttää järjestyksen ryhmän sisällä", () => {
    const chest = EXERCISES.filter((e) => e.muscleGroup === "Rinta");
    const legs = EXERCISES.filter((e) => e.muscleGroup === "Jalat");
    const groups = groupByMuscle([...chest, ...legs]);
    expect(groups.map((g) => g.muscleGroup)).toEqual(["Jalat", "Rinta"]);
    expect(groups[1].exercises).toEqual(chest);
  });

  it("palauttaa tyhjän listan, kun liikkeitä ei ole", () => {
    expect(groupByMuscle([])).toEqual([]);
  });
});
