import { describe, expect, it } from "vitest";
import { EXERCISES } from "../data/exercises";
import { ANIMATIONS } from "../anim/animations";
import { HOME_INVENTORY } from "../training/inventory";
import { CIRCUIT_MINUTES, CIRCUIT_POOL, candidatesFor, circuitSeconds, dailyVariation, generateCircuit } from "./generator";
import { buildPhases, GET_READY_SECONDS, remainingSeconds, summarizeCircuit } from "./session";
import { suggestCircuit } from "./suggest";
import { LEVELS } from "../training/generator";

const HOME = HOME_INVENTORY.items;

describe("kuntopiirin generaattori", () => {
  it("piirin liikkeet ovat liikepankissa ja niillä on animaatio", () => {
    for (const list of Object.values(CIRCUIT_POOL))
      for (const p of list) {
        const ex = EXERCISES.find((e) => e.slug === p.slug);
        expect(ex, p.slug).toBeDefined();
        expect(ANIMATIONS[ex!.animation], p.slug).toBeDefined();
      }
  });

  it("kotivälineillä kesto osuu 10–20 minuutin pyyntöön ±1 min kaikilla tasoilla", () => {
    for (const level of LEVELS)
      for (const minutes of CIRCUIT_MINUTES) {
        const c = generateCircuit({ minutes, level, equipment: HOME });
        expect(c.stations.length).toBeGreaterThanOrEqual(4);
        expect(Math.abs(circuitSeconds(c) - minutes * 60), `${level} ${minutes}`).toBeLessThanOrEqual(60);
        expect(new Set(c.stations.map((s) => s.slug)).size).toBe(c.stations.length);
      }
  });

  it("kotivälineillä mukaan tulee kahvakuula- ja kuminauhaliikkeitä", () => {
    const slugs = new Set<string>();
    for (let v = 0; v < 6; v++) generateCircuit({ minutes: 15, level: "keskitaso", equipment: HOME, variation: v }).stations.forEach((s) => slugs.add(s.slug));
    expect(slugs.has("kahvakuulaheilautus")).toBe(true);
    expect(slugs.has("goblet-kyykky")).toBe(true);
    expect([...slugs].some((s) => s.startsWith("nauha") || s.endsWith("nauhalla"))).toBe(true);
  });

  it("pelkällä kehonpainolla piiri onnistuu ilman välineliikkeitä", () => {
    const c = generateCircuit({ minutes: 10, level: "aloittelija", equipment: [] });
    expect(c.stations.length).toBe(5);
    for (const s of c.stations) expect(["Kehonpaino"]).toContain(EXERCISES.find((e) => e.slug === s.slug)!.equipment);
  });

  it("burpee vain keskitasolle ja kokeneelle, pois jätetyt liikkeet eivät tule", () => {
    expect(candidatesFor("syke", "aloittelija", HOME)).not.toContain("burpee");
    expect(candidatesFor("syke", "kokenut", HOME)).toContain("burpee");
    expect(candidatesFor("syke", "kokenut", HOME, ["haarahyppy"])).not.toContain("haarahyppy");
  });

  it("vaihtelu vaihtaa liikkeitä ja sama päivä antaa saman piirin", () => {
    const a = generateCircuit({ minutes: 15, level: "keskitaso", equipment: HOME, variation: 0 });
    const b = generateCircuit({ minutes: 15, level: "keskitaso", equipment: HOME, variation: 1 });
    expect(a.stations.map((s) => s.slug)).not.toEqual(b.stations.map((s) => s.slug));
    expect(dailyVariation("2026-12-12")).toBe(dailyVariation("2026-12-12"));
  });
});

describe("ohjattu piiri", () => {
  const c = generateCircuit({ minutes: 10, level: "aloittelija", equipment: HOME });

  it("vaiheet: valmistautuminen, työ ja lepo vuorotellen, kierrostauko kierrosten välissä", () => {
    const phases = buildPhases(c);
    expect(phases[0].kind).toBe("valmistaudu");
    expect(phases.filter((p) => p.kind === "tyo")).toHaveLength(c.rounds * c.stations.length);
    expect(phases.filter((p) => p.kind === "kierroslepo")).toHaveLength(c.rounds - 1);
    expect(phases[phases.length - 1].kind).toBe("tyo");
    expect(remainingSeconds(phases, 0, 0)).toBe(GET_READY_SECONDS + circuitSeconds(c));
    // Lepo näyttää seuraavan aseman
    expect(phases[2]).toMatchObject({ kind: "lepo", station: 1 });
  });

  it("yhteenveto laskee työjaksot ja täydet kierrokset", () => {
    const phases = buildPhases(c);
    const work = phases.map((p, i) => (p.kind === "tyo" ? i : -1)).filter((i) => i >= 0);
    const firstRoundAndOne = new Set(work.slice(0, c.stations.length + 1));
    const sum = summarizeCircuit(c, phases, firstRoundAndOne, 333.4);
    expect(sum).toEqual({ intervals: c.stations.length + 1, rounds: 1, durationSec: 333 });
  });
});

describe("piirin ehdotus", () => {
  // ma, ke, pe -ohjelma. 2026-12-12 on lauantai.
  const weekdays = [1, 3, 5];

  it("ehdottaa lepopäivänä, kun viikon treenejä jäi väliin", () => {
    const s = suggestCircuit({ today: "2026-12-12", weekdays, workoutDates: ["2026-12-07", "2026-12-09"], circuitDates: [] });
    expect(s?.shortfall).toBe(1);
  });

  it("ei ehdota, kun tavoite on täynnä, piiri on jo tehty tai tänään on treenipäivä", () => {
    expect(suggestCircuit({ today: "2026-12-12", weekdays, workoutDates: ["2026-12-07", "2026-12-09", "2026-12-11"], circuitDates: [] })).toBeNull();
    expect(suggestCircuit({ today: "2026-12-12", weekdays, workoutDates: ["2026-12-07", "2026-12-09"], circuitDates: ["2026-12-12"] })).toBeNull();
    expect(suggestCircuit({ today: "2026-12-11", weekdays, workoutDates: [], circuitDates: [] })).toBeNull();
  });

  it("viikon jäljellä olevat treenipäivät lasketaan mukaan", () => {
    // ti: ma jäi väliin, mutta ke ja pe ovat vielä edessä -> 0 + 2 < 3 -> ehdottaa yhtä
    expect(suggestCircuit({ today: "2026-12-08", weekdays, workoutDates: [], circuitDates: [] })?.shortfall).toBe(1);
    // ti: ma tehty -> 1 + 2 = 3
    expect(suggestCircuit({ today: "2026-12-08", weekdays, workoutDates: ["2026-12-07"], circuitDates: [] })).toBeNull();
  });

  it("ohjelman aloitusta edeltäviä treenipäiviä ei odoteta", () => {
    // Ohjelma aloitettiin lauantaina: viikon ma, ke ja pe eivät kuulu tavoitteeseen.
    expect(suggestCircuit({ today: "2026-12-12", weekdays, startDate: "2026-12-12", workoutDates: [], circuitDates: [] })).toBeNull();
    // Aloitettu keskiviikkona, ke jäi väliin: pe tehty -> 1/2
    expect(suggestCircuit({ today: "2026-12-12", weekdays, startDate: "2026-12-09", workoutDates: ["2026-12-11"], circuitDates: [] })?.shortfall).toBe(1);
  });

  it("aiemmin viikolla tehty piiri kuittaa vajetta", () => {
    expect(suggestCircuit({ today: "2026-12-12", weekdays, workoutDates: ["2026-12-07"], circuitDates: ["2026-12-10"] })?.shortfall).toBe(1);
  });
});
