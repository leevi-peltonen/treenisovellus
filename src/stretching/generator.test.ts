import { describe, expect, it } from "vitest";
import { stretchBySlug } from "../data/stretches";
import { ROUTINE_INFO, ROUTINE_TYPES, alternatives, generateRoutine, itemSeconds, seedFrom, swapItem, TRANSITION_SECONDS } from "./generator";

const ALL_GEAR = ["Kuminauha", "Kahvakuula", "Tuoli"] as const;

describe("venyttelygeneraattori", () => {
  it("rutiini mahtuu valittuun aikaan ja täyttää sen lähes kokonaan", () => {
    for (const type of ROUTINE_TYPES)
      for (const minutes of ROUTINE_INFO[type].minutes) {
        const r = generateRoutine({ type, minutes, equipment: ALL_GEAR, seed: 7 });
        expect(r.totalSeconds, `${type} ${minutes}`).toBeLessThanOrEqual(minutes * 60);
        expect(r.items.length, `${type} ${minutes}`).toBeGreaterThan(1);
        expect(r.totalSeconds, `${type} ${minutes}`).toBeGreaterThan(minutes * 60 * 0.7);
      }
  });

  it("taukojumppa sisältää vain tuolilla tai seisten tehtäviä", () => {
    for (let seed = 1; seed < 20; seed++) {
      const r = generateRoutine({ type: "taukojumppa", minutes: 5, equipment: ALL_GEAR, seed });
      for (const i of r.items) expect(stretchBySlug(i.slug)!.place, i.slug).not.toBe("lattia");
    }
  });

  it("toispuolinen venytys lasketaan molemmille puolille", () => {
    const one = { slug: "perhosvenytys", dose: { seconds: 30 } };
    const two = { slug: "lonkankoukistajan-venytys", dose: { seconds: 30 } };
    expect(itemSeconds(one)).toBe(30 + TRANSITION_SECONDS);
    expect(itemSeconds(two)).toBe(2 * (30 + TRANSITION_SECONDS));
  });

  it("ilman välineitä ei valita välinettä vaativia", () => {
    const r = generateRoutine({ type: "iltavenyttely", minutes: 20, equipment: [], seed: 3 });
    expect(r.items.map((i) => i.slug)).not.toContain("takareiden-venytys-kuminauhalla");
    const t = generateRoutine({ type: "taukojumppa", minutes: 5, equipment: [], seed: 3 });
    for (const i of t.items) expect(stretchBySlug(i.slug)!.equipment, i.slug).not.toContain("Tuoli");
  });

  it("lantion asento: ensin venytykset, sitten aktivoinnit", () => {
    const r = generateRoutine({ type: "lantion-asento", minutes: 10, equipment: ALL_GEAR, seed: 5 });
    const slugs = r.items.map((i) => i.slug);
    for (const a of ["lantion-taaksekallistus", "kuollut-otokka", "pakaranosto-pito"]) expect(slugs).toContain(a);
    expect(slugs.some((s) => s.startsWith("lonkankoukistajan-venytys"))).toBe(true);
    const types = r.items.map((i) => stretchBySlug(i.slug)!.type);
    expect(types.indexOf("aktivointi")).toBeGreaterThan(types.lastIndexOf("staattinen"));
  });

  it("painotettu alue on aina mukana", () => {
    for (let seed = 1; seed < 15; seed++) {
      const r = generateRoutine({ type: "iltavenyttely", minutes: 10, equipment: ALL_GEAR, emphasis: ["Pohkeet"], seed });
      expect(r.items.some((i) => stretchBySlug(i.slug)!.area === "Pohkeet" || stretchBySlug(i.slug)!.alsoAreas?.includes("Pohkeet"))).toBe(true);
    }
  });

  it("treenin jälkeen painottaa päivän lihasryhmiä", () => {
    const r = generateRoutine({ type: "treenin-jalkeen", minutes: 5, equipment: ALL_GEAR, muscleGroups: ["Jalat"], seed: 11 });
    const legAreas = ["Etureidet", "Takareidet", "Pakarat", "Pohkeet", "Lonkka ja lantio"];
    const legs = r.items.filter((i) => legAreas.includes(stretchBySlug(i.slug)!.area));
    expect(legs.length).toBeGreaterThanOrEqual(Math.ceil(r.items.length / 2));
  });

  it("järjestys etenee seisten → lattialla → makuulla", () => {
    const order = ["seisten", "tuolilla", "polvillaan", "istuen", "makuulla"];
    const r = generateRoutine({ type: "iltavenyttely", minutes: 20, equipment: ALL_GEAR, seed: 2 });
    const idx = r.items.map((i) => order.indexOf(stretchBySlug(i.slug)!.posture));
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });

  it("vaihtelee päivästä toiseen", () => {
    const lists = new Set(
      ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].map((d) =>
        generateRoutine({ type: "taukojumppa", minutes: 5, equipment: ALL_GEAR, seed: seedFrom(d) })
          .items.map((i) => i.slug)
          .join(","),
      ),
    );
    expect(lists.size).toBeGreaterThan(1);
  });

  it("liikkuvuustestin painotus nostaa alueen mukaan", () => {
    const r = generateRoutine({ type: "iltavenyttely", minutes: 10, equipment: ALL_GEAR, weights: { Takareidet: 3 }, seed: 4 });
    expect(stretchBySlug(r.items.find((i) => stretchBySlug(i.slug)!.area === "Takareidet")?.slug ?? "")).toBeDefined();
  });

  it("venytyksen voi vaihtaa saman alueen toiseen", () => {
    const r = generateRoutine({ type: "taukojumppa", minutes: 3, equipment: ALL_GEAR, seed: 9 });
    const index = r.items.findIndex((_, i) => alternatives(r, i, { equipment: ALL_GEAR }).length > 0);
    expect(index).toBeGreaterThanOrEqual(0);
    const alts = alternatives(r, index, { equipment: ALL_GEAR });
    const swapped = swapItem(r, index, alts[0].slug);
    expect(swapped.items[index].slug).toBe(alts[0].slug);
    expect(swapped.items.length).toBe(r.items.length);
  });
});
