/**
 * Venyttelyrutiinien generaattori. Puhdas funktio: rutiinityypistä, kestosta, välineistä ja
 * painotuksista syntyy valmis lista venytyksiä pitoineen, samaan tapaan kuin treeniohjelma.
 */
import { STRETCHES, areasOf, stretchBySlug, type StretchArea, type StretchDose, type StretchInfo, type StretchPosture } from "../data/stretches";
import type { MuscleGroup } from "../data/exercises";
import { STRETCH_ANIMATIONS } from "../anim/stretchAnimations";

export const ROUTINE_TYPES = ["taukojumppa", "lantion-asento", "treenin-jalkeen", "lammittely", "iltavenyttely"] as const;
export type RoutineType = (typeof ROUTINE_TYPES)[number];

export const ROUTINE_INFO: Record<RoutineType, { label: string; text: string; minutes: number[] }> = {
  taukojumppa: {
    label: "Taukojumppa",
    text: "Tuolilla ja seisten työpisteen vieressä: lonkankoukistajat, rintaranka, rinta, niska ja ranteet.",
    minutes: [3, 5],
  },
  "lantion-asento": {
    label: "Lantion asento",
    text: "Lonkankoukistajat ja etureidet venytetään, sitten pakarat ja vatsat aktivoidaan.",
    minutes: [10, 15],
  },
  "treenin-jalkeen": { label: "Treenin jälkeen", text: "Rauhalliset venytykset päivän treenin lihasryhmille.", minutes: [5, 10] },
  lammittely: { label: "Lämmittely", text: "Dynaamiset liikkuvuusliikkeet ennen treeniä.", minutes: [5] },
  iltavenyttely: { label: "Iltavenyttely", text: "Rauhalliset lattiavenytykset pidemmillä pidoilla.", minutes: [10, 15, 20] },
};

/** Välineet, jotka käyttäjällä voi olla tai olla olematta. Seinä, oviaukko ja matto löytyvät kotoa aina. */
export const STRETCH_GEAR = ["Kuminauha", "Kahvakuula", "Tuoli"] as const;
export type StretchGear = (typeof STRETCH_GEAR)[number];

/** Aika asentoon menoon ennen pitoa tai toistoja (s). */
export const TRANSITION_SECONDS = 5;

/**
 * Istumatyön oletuspainotus, kun liikkuvuustestiä ei ole tehty: lonkankoukistajat,
 * rintaranka, rinta ja niska kiristyvät pitkästä istumisesta.
 */
export const DESK_EMPHASIS: StretchArea[] = ["Lonkka ja lantio", "Rintaranka", "Rinta ja olkapäät", "Niska"];

/** Treenin lihasryhmistä kohdealueiksi (treenin jälkeen ja lämmittely). */
const MUSCLE_AREAS: Record<MuscleGroup, StretchArea[]> = {
  Jalat: ["Etureidet", "Takareidet", "Pakarat", "Pohkeet", "Lonkka ja lantio"],
  Rinta: ["Rinta ja olkapäät", "Rintaranka"],
  Selkä: ["Rintaranka", "Alaselkä"],
  Olkapäät: ["Rinta ja olkapäät"],
  Kädet: ["Ranteet ja kyynärvarret", "Rinta ja olkapäät"],
  Keskivartalo: ["Alaselkä", "Lonkka ja lantio"],
  "Koko keho": ["Lonkka ja lantio", "Rintaranka", "Takareidet"],
};

export interface RoutineInput {
  type: RoutineType;
  minutes: number;
  /** Käytettävissä olevat välineet. */
  equipment: readonly StretchGear[];
  /** Alueet, jotka ovat aina mukana (esim. käyttäjän valinta). */
  emphasis?: readonly StretchArea[];
  /** Päivän treenin lihasryhmät (treenin jälkeen ja lämmittely). */
  muscleGroups?: readonly MuscleGroup[];
  /** Liikkuvuustestien painotukset: suurempi = kireämpi alue (0–3). */
  weights?: Partial<Record<StretchArea, number>>;
  /** Vaihtelun siemen, esim. päivämäärästä: sama päivä tuottaa saman rutiinin. */
  seed?: number;
}

export interface RoutineItem {
  slug: string;
  dose: StretchDose;
}

/** Kirjattava rutiinin tyyppi: generaattorin tyypit ja yksittäinen "Kokeile"-venytys. */
export type SessionType = RoutineType | "yksittainen";

export interface Routine {
  type: SessionType;
  minutes: number;
  items: RoutineItem[];
  /** Arvioitu kesto sekunteina siirtymineen. */
  totalSeconds: number;
}

/** Alueet, jotka tyypin rutiinissa on aina (jos aika riittää). */
const TYPE_MUST: Record<RoutineType, StretchArea[]> = {
  taukojumppa: ["Lonkka ja lantio", "Rintaranka", "Niska", "Rinta ja olkapäät"],
  "lantion-asento": ["Lonkka ja lantio", "Etureidet"],
  "treenin-jalkeen": [],
  lammittely: [],
  iltavenyttely: [],
};

/** Ydinliikkeet, jotka kuuluvat tyypin jokaiseen rutiiniin. */
const TYPE_CORE: Record<RoutineType, string[]> = {
  taukojumppa: ["lonkankoukistajan-venytys-seisten"],
  "lantion-asento": ["lantion-taaksekallistus", "kuollut-otokka", "pakaranosto-pito"],
  "treenin-jalkeen": [],
  lammittely: [],
  iltavenyttely: [],
};

const POSTURE_ORDER: StretchPosture[] = ["seisten", "tuolilla", "polvillaan", "istuen", "makuulla"];

/** Toistoliikkeen yhden toiston kesto (s), animaation mukaan. */
export function repSeconds(slug: string): number {
  const s = stretchBySlug(slug);
  return (s && STRETCH_ANIMATIONS[s.animation]?.duration) || 3;
}

/** Venytyksen puolten määrä rutiinissa (toispuolinen tehdään molemmille puolille). */
export function sideCount(slug: string): number {
  return stretchBySlug(slug)?.sides === "molemmat" ? 2 : 1;
}

/** Yhden venytyksen kesto rutiinissa sekunteina: kaikki puolet siirtymineen. */
export function itemSeconds(item: RoutineItem): number {
  const active = "seconds" in item.dose ? item.dose.seconds : item.dose.reps * repSeconds(item.slug);
  return sideCount(item.slug) * (TRANSITION_SECONDS + active);
}

export function routineSeconds(items: readonly RoutineItem[]): number {
  return items.reduce((n, i) => n + itemSeconds(i), 0);
}

/** Pieni toistettava satunnaislukugeneraattori (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Merkkijonosta (esim. päivämäärä) siemen. */
export function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Kelpaako venytys rutiinityyppiin ja välineisiin. */
export function fitsRoutine(s: StretchInfo, input: Pick<RoutineInput, "type" | "equipment">): boolean {
  const gearOk = s.equipment.every((e) => !(STRETCH_GEAR as readonly string[]).includes(e) || input.equipment.includes(e as StretchGear));
  if (!gearOk) return false;
  switch (input.type) {
    case "taukojumppa":
      // Työpisteellä ei nosteta kahvakuulaa eikä mennä lattialle.
      return s.place !== "lattia" && !s.equipment.includes("Kahvakuula");
    case "lantion-asento":
      return (s.type === "staattinen" && areasOf(s).some((a) => a === "Lonkka ja lantio" || a === "Etureidet")) || TYPE_CORE["lantion-asento"].includes(s.slug);
    case "treenin-jalkeen":
      return s.type === "staattinen";
    case "lammittely":
      return s.type !== "staattinen";
    case "iltavenyttely":
      return s.type === "staattinen" && s.place === "lattia";
  }
}

/** Tyypin omat painotetut alueet. */
function typeAreas(input: RoutineInput): StretchArea[] {
  switch (input.type) {
    case "taukojumppa":
      return ["Lonkka ja lantio", "Rintaranka", "Rinta ja olkapäät", "Niska", "Ranteet ja kyynärvarret"];
    case "lantion-asento":
      return ["Lonkka ja lantio", "Etureidet", "Pakarat"];
    case "treenin-jalkeen":
    case "lammittely": {
      const groups = input.muscleGroups?.length ? input.muscleGroups : (["Koko keho"] as MuscleGroup[]);
      return [...new Set(groups.flatMap((g) => MUSCLE_AREAS[g]))];
    }
    case "iltavenyttely":
      return DESK_EMPHASIS;
  }
}

/** Pito rutiinityypin mukaan: taukojumpassa lyhyet, illalla pitkät. */
function doseFor(s: StretchInfo, type: RoutineType): StretchDose {
  if ("reps" in s.dose) {
    const reps = type === "taukojumppa" || type === "lammittely" ? Math.max(6, Math.round(s.dose.reps * 0.8)) : s.dose.reps;
    return { reps };
  }
  const seconds = { taukojumppa: 25, "lantion-asento": Math.max(40, s.dose.seconds), "treenin-jalkeen": 30, lammittely: 20, iltavenyttely: 50 }[type];
  return { seconds };
}

function sortForFlow(items: RoutineItem[], type: RoutineType): RoutineItem[] {
  const key = (i: RoutineItem) => {
    const s = stretchBySlug(i.slug)!;
    // Lantion asento: ensin venytetään kireät, sitten aktivoidaan heikot.
    const phase = type === "lantion-asento" && s.type === "aktivointi" ? 1 : 0;
    return phase * 10 + POSTURE_ORDER.indexOf(s.posture);
  };
  return items.map((it, n) => ({ it, n })).sort((a, b) => key(a.it) - key(b.it) || a.n - b.n).map((x) => x.it);
}

/**
 * Kokoaa venyttelyrutiinin. Painotetut alueet ovat aina mukana (jos niille löytyy sopiva
 * venytys), loput valitaan painotuksen ja siemenen mukaan, ja rutiini mahtuu valittuun aikaan.
 */
export function generateRoutine(input: RoutineInput): Routine {
  const random = rng(input.seed ?? 1);
  const budget = input.minutes * 60;
  const pool = STRETCHES.filter((s) => fitsRoutine(s, input));
  const favored = new Set<StretchArea>(typeAreas(input));
  const must = [...new Set([...(input.emphasis ?? []), ...TYPE_MUST[input.type]])];

  const score = (s: StretchInfo) => {
    let v = random();
    for (const a of areasOf(s)) {
      const main = a === s.area ? 1 : 0.5;
      if (favored.has(a)) v += 2 * main;
      if (input.emphasis?.includes(a)) v += 3 * main;
      v += (input.weights?.[a] ?? 0) * main;
    }
    return v;
  };
  const ranked = pool.map((s) => ({ s, v: score(s) })).sort((a, b) => b.v - a.v).map((x) => x.s);

  const chosen: RoutineItem[] = [];
  const add = (s: StretchInfo) => {
    if (chosen.some((c) => c.slug === s.slug)) return false;
    const item = { slug: s.slug, dose: doseFor(s, input.type) };
    if (routineSeconds([...chosen, item]) > budget) return false;
    chosen.push(item);
    return true;
  };

  // Rutiinin ydinliikkeet varataan ensin (esim. lantion asennon aktivoinnit).
  for (const slug of TYPE_CORE[input.type]) {
    const s = stretchBySlug(slug)!;
    if (fitsRoutine(s, input)) add(s);
  }
  for (const area of must) {
    const best = ranked.find((s) => areasOf(s).includes(area) && !chosen.some((c) => c.slug === s.slug));
    if (best) add(best);
  }
  for (const s of ranked) add(s);

  // Jäljelle jäävä aika pidennetään pitoihin, jotta rutiini täyttää valitun ajan.
  let spare = budget - routineSeconds(chosen);
  const statics = chosen.filter((c) => "seconds" in c.dose);
  for (let round = 0; spare > 0 && statics.length && round < 20; round++) {
    for (const c of statics) {
      const step = 5 * sideCount(c.slug);
      if (spare < step || !("seconds" in c.dose) || c.dose.seconds >= 90) continue;
      c.dose = { seconds: c.dose.seconds + 5 };
      spare -= step;
    }
  }

  const items = sortForFlow(chosen, input.type);
  return { type: input.type, minutes: input.minutes, items, totalSeconds: routineSeconds(items) };
}

/** Venytykset, joilla rutiinin kohdan voi vaihtaa: sama alue, sopii rutiiniin, ei jo mukana. */
export function alternatives(routine: Routine, index: number, input: Pick<RoutineInput, "equipment">): StretchInfo[] {
  const current = stretchBySlug(routine.items[index]?.slug ?? "");
  if (!current) return [];
  const used = new Set(routine.items.map((i) => i.slug));
  return STRETCHES.filter(
    (s) =>
      !used.has(s.slug) &&
      (routine.type === "yksittainen" || fitsRoutine(s, { type: routine.type, equipment: input.equipment })) &&
      areasOf(s).some((a) => areasOf(current).includes(a)),
  );
}

/** Vaihtaa rutiinin kohdan toiseen venytykseen. Toistot ja pidot tulevat uudesta venytyksestä. */
export function swapItem(routine: Routine, index: number, slug: string): Routine {
  const s = stretchBySlug(slug);
  if (!s) return routine;
  const dose = routine.type === "yksittainen" ? s.dose : doseFor(s, routine.type);
  const items = routine.items.map((it, i) => (i === index ? { slug, dose } : it));
  return { ...routine, items, totalSeconds: routineSeconds(items) };
}
