/**
 * Treeniohjelman generaattori. Puhdas funktio: asetuksista syntyy valmis ohjelma
 * (päivät, liikkeet, sarjat, toistoalueet, lepoajat ja arvioidut aloituspainot).
 */
import { EXERCISES } from "../data/exercises";
import { canDo, metaFor, roundWeight } from "./meta";
import type { Inventory } from "./inventory";
import type { Sex } from "../diet/calc";
import { balanceSets } from "./muscles";

export const LEVELS = ["aloittelija", "keskitaso", "kokenut"] as const;
export type Level = (typeof LEVELS)[number];
export const GOALS = ["lihasmassa", "voima", "yleiskunto"] as const;
export type Goal = (typeof GOALS)[number];

export const LEVEL_INFO: Record<Level, { label: string; text: string }> = {
  aloittelija: { label: "Aloittelija", text: "Alle vuosi säännöllistä treeniä. Vähemmän liikkeitä, tekniikka edellä." },
  keskitaso: { label: "Keskitaso", text: "1–3 vuotta treeniä, perusliikkeet hallussa." },
  kokenut: { label: "Kokenut", text: "Yli 3 vuotta treeniä. Enemmän sarjoja ja liikkeitä." },
};
export const GOAL_INFO: Record<Goal, { label: string; text: string }> = {
  lihasmassa: { label: "Lihasmassa", text: "Keskiraskaat sarjat, 6–15 toistoa." },
  voima: { label: "Voima", text: "Raskaat perusliikkeet, 3–6 toistoa." },
  yleiskunto: { label: "Yleiskunto", text: "Kevyemmät sarjat, lyhyet levot ja sykettä nostava loppuliike." },
};

export interface ProgramSettings {
  level: Level;
  goal: Goal;
  /** ISO-viikonpäivät 1–7, joina treenataan. Päivien määrä ratkaisee jaon. */
  weekdays: number[];
  equipment: string[];
  /** Kehonpaino kg aloituspainojen arvioon (valinnainen). */
  bodyweightKg?: number | null;
  sex?: Sex | null;
  /** Jakson numero: vaihtaa apuliikkeiden variaatioita uudessa jaksossa. */
  variation?: number;
  /** Omat painot: aloituspainot pyöristetään niihin (#37). */
  inventory?: Inventory | null;
  /** Vältettävät liikkeet (#46): tilalle valitaan saman liikemallin seuraava ehdokas. */
  avoid?: string[];
}

export interface GeneratedExercise {
  slug: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSec: number;
  weightKg: number | null;
}

export interface GeneratedDay {
  name: string;
  exercises: GeneratedExercise[];
}

export interface GeneratedProgram {
  name: string;
  split: string;
  days: GeneratedDay[];
}

export const DEFAULT_WEEKDAYS: Record<number, number[]> = {
  1: [3],
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
  7: [1, 2, 3, 4, 5, 6, 7],
};

// --- Liikemallit: ehdokkaat mieluisuusjärjestyksessä --------------------------------

const P = {
  squat: ["takakyykky", "goblet-kyykky", "sumokyykky", "kyykky"],
  squatAlt: ["askelkyykky", "bulgarialainen-askelkyykky", "goblet-kyykky", "sumokyykky", "kyykky"],
  hinge: ["maastaveto", "kasipainomaastaveto", "romanialainen-maastaveto", "kahvakuulaheilautus", "pakaranosto"],
  hingeLight: ["romanialainen-maastaveto", "kasipainomaastaveto", "kahvakuulaheilautus", "pakaranosto"],
  lunge: ["askelkyykky", "bulgarialainen-askelkyykky", "kyykky"],
  glute: ["pakaranosto", "yhden-jalan-pakaranosto"],
  calf: ["pohjenousu"],
  hpush: ["penkkipunnerrus", "kasipainopenkki", "lattiapunnerrus", "punnerrus"],
  hpushAlt: ["kasipainopenkki", "dipit", "punnerrus", "rintapunnerrus-nauhalla", "lattiapunnerrus"],
  vpush: ["pystypunnerrus", "kasipainopystypunnerrus", "vipunosto-eteen", "punnerrus"],
  vpull: ["leuanveto", "kulmasoutu", "yhden-kaden-soutu", "nauhasoutu", "superman"],
  hpull: ["kulmasoutu", "yhden-kaden-soutu", "nauhasoutu", "takaolkapaa-vipunosto", "superman"],
  rear: ["takaolkapaa-vipunosto", "face-pull", "superman", "nauhan-erotteluveto"],
  back: ["superman"],
  lateral: ["vipunosto-sivulle", "vipunosto-eteen"],
  biceps: ["hauiskaanto", "vasarakaanto", "nauhahauiskaanto"],
  bicepsAlt: ["vasarakaanto", "hauiskaanto", "nauhahauiskaanto"],
  triceps: ["ojentajapunnerrus-paan-yli", "dipit", "nauhaojentaja", "punnerrus"],
  core: ["lankku", "jalkojen-nosto", "vatsarutistus", "venalainen-kierto", "pallof-punnerrus", "kuollut-karpanen", "kylkilankku"],
  coreAlt: ["jalkojen-nosto", "pallof-punnerrus", "venalainen-kierto", "vatsarutistus", "lankku", "lintukoira"],
  conditioning: ["burpee", "vuorikiipeilija", "kahvakuulaheilautus", "haarahyppy"],
} satisfies Record<string, string[]>;

/** Liikemallit, joiden ehdokkaat ovat keskenään vaihdettavissa ohjelmassa. */
export const PATTERNS: string[][] = Object.values(P);

type Slot = { c: string[]; main?: boolean };
const main = (c: string[]): Slot => ({ c, main: true });
const acc = (c: string[]): Slot => ({ c });

const DAYS: Record<string, Slot[]> = {
  "Koko keho A": [main(P.squat), main(P.hpush), main(P.hpull), acc(P.hingeLight), acc(P.lateral), acc(P.biceps), acc(P.core)],
  "Koko keho B": [main(P.hinge), main(P.vpush), main(P.vpull), acc(P.lunge), acc(P.triceps), acc(P.calf), acc(P.coreAlt)],
  "Koko keho C": [main(P.squat), main(P.hpushAlt), main(P.vpull), acc(P.glute), acc(P.rear), acc(P.bicepsAlt), acc(P.core)],
  "Ylävartalo A": [main(P.hpush), main(P.hpull), main(P.vpush), acc(P.vpull), acc(P.lateral), acc(P.biceps), acc(P.triceps)],
  "Alavartalo A": [main(P.squat), main(P.hingeLight), acc(P.lunge), acc(P.calf), acc(P.core), acc(P.glute)],
  "Ylävartalo B": [main(P.vpush), main(P.vpull), acc(P.hpushAlt), acc(P.hpull), acc(P.rear), acc(P.bicepsAlt), acc(P.triceps)],
  "Alavartalo B": [main(P.hinge), acc(P.squatAlt), acc(P.glute), acc(P.calf), acc(P.coreAlt)],
  "Työntävät": [main(P.hpush), main(P.vpush), acc(P.hpushAlt), acc(P.lateral), acc(P.triceps), acc(P.core)],
  "Vetävät": [main(P.vpull), main(P.hpull), acc(P.rear), acc(P.biceps), acc(P.back), acc(P.bicepsAlt)],
  "Jalat": [main(P.squat), main(P.hingeLight), acc(P.lunge), acc(P.glute), acc(P.calf), acc(P.coreAlt)],
  "Työntävät B": [main(P.vpush), main(P.hpushAlt), acc(P.hpush), acc(P.lateral), acc(P.triceps), acc(P.coreAlt)],
  "Vetävät B": [main(P.hpull), main(P.vpull), acc(P.rear), acc(P.bicepsAlt), acc(P.back), acc(P.biceps)],
  "Jalat B": [main(P.hinge), main(P.squatAlt), acc(P.glute), acc(P.calf), acc(P.core)],
};

const DAY_LABEL: Record<string, string> = { "Työntävät B": "Työntävät 2", "Vetävät B": "Vetävät 2", "Jalat B": "Jalat 2" };
const FILL = ["pakaranosto", "superman", "lankku", "jalkojen-nosto", "venalainen-kierto", "vatsarutistus", "vuorikiipeilija"];

function chooseSplit(level: Level, perWeek: number): { split: string; days: string[] } {
  if (perWeek <= 2) return { split: "Koko keho", days: ["Koko keho A", "Koko keho B"] };
  if (perWeek === 3) {
    if (level === "aloittelija") return { split: "Koko keho", days: ["Koko keho A", "Koko keho B"] };
    if (level === "keskitaso") return { split: "Koko keho", days: ["Koko keho A", "Koko keho B", "Koko keho C"] };
    return { split: "Push / Pull / Jalat", days: ["Työntävät", "Vetävät", "Jalat"] };
  }
  if (perWeek === 4 || level === "aloittelija")
    return { split: "Ylä / Ala", days: ["Ylävartalo A", "Alavartalo A", "Ylävartalo B", "Alavartalo B"] };
  if (perWeek === 5)
    return { split: "Ylä / Ala + Push / Pull / Jalat", days: ["Ylävartalo A", "Alavartalo A", "Työntävät", "Vetävät", "Jalat"] };
  return {
    split: "Push / Pull / Jalat ×2",
    days: ["Työntävät", "Vetävät", "Jalat", "Työntävät B", "Vetävät B", "Jalat B"],
  };
}

const EXERCISES_PER_DAY: Record<Level, number> = { aloittelija: 5, keskitaso: 6, kokenut: 7 };
const SETS: Record<Level, { main: number; acc: number }> = {
  aloittelija: { main: 3, acc: 2 },
  keskitaso: { main: 3, acc: 3 },
  kokenut: { main: 4, acc: 3 },
};
const REPS: Record<Goal, { main: [number, number]; acc: [number, number] }> = {
  voima: { main: [3, 6], acc: [6, 10] },
  lihasmassa: { main: [6, 10], acc: [10, 15] },
  yleiskunto: { main: [10, 15], acc: [12, 20] },
};
const REST: Record<Goal, { main: number; acc: number }> = {
  voima: { main: 180, acc: 120 },
  lihasmassa: { main: 120, acc: 75 },
  yleiskunto: { main: 75, acc: 45 },
};
const LEVEL_FACTOR: Record<Level, number> = { aloittelija: 1, keskitaso: 1.5, kokenut: 2 };

/** Toistoalue liikkeelle tason ja tavoitteen mukaan. Aikaliikkeissä sekunnit. */
export function repRange(slug: string, level: Level, goal: Goal, isMain: boolean): [number, number] {
  const m = metaFor(slug);
  if (m.unit === "sekunnit") return level === "aloittelija" ? [20, 40] : level === "keskitaso" ? [30, 60] : [45, 90];
  if (m.conditioning && m.load === "kehonpaino") return [10, 15];
  if (m.load === "kehonpaino") {
    if (slug === "leuanveto" || slug === "dipit") return level === "aloittelija" ? [3, 8] : [5, 12];
    return level === "aloittelija" ? [8, 15] : [10, 20];
  }
  let [lo, hi] = REPS[goal][isMain ? "main" : "acc"];
  // Aloittelija ei tee maksimaalisen raskaita sarjoja: vähintään 5 toistoa.
  if (level === "aloittelija" && lo < 5) [lo, hi] = [5, 8];
  // Pienet liikkeet eivät mene alle 8 toiston.
  if (!m.compound && lo < 8) [lo, hi] = [8, 12];
  return [lo, hi];
}

/** Arvioitu aloituspaino. Null, jos kehonpainoa ei tiedetä tai liike on kehonpainoliike. */
export function estimateStartWeight(
  slug: string,
  s: Pick<ProgramSettings, "level" | "goal" | "bodyweightKg" | "sex" | "inventory">,
): number | null {
  const m = metaFor(slug);
  if (!s.bodyweightKg || m.startRatio === undefined) return null;
  let kg = s.bodyweightKg * m.startRatio * LEVEL_FACTOR[s.level];
  if (s.sex === "nainen") kg *= m.upper ? 0.6 : 0.8;
  if (s.goal === "voima" && m.compound) kg *= 1.1;
  if (s.goal === "yleiskunto") kg *= 0.85;
  return roundWeight(slug, kg, s.inventory);
}

function pick(slot: Slot, available: string[], used: Set<string>, variation: number, avoid: string[] = []): string | null {
  const options = slot.c.filter((slug) => {
    const e = EXERCISES.find((x) => x.slug === slug);
    return e && canDo(e, available) && !used.has(slug) && !avoid.includes(slug);
  });
  if (options.length === 0) return null;
  // Uusi jakso vaihtaa apuliikkeitä, perusliikkeet pysyvät.
  return options[slot.main ? 0 : variation % options.length];
}

export function generateProgram(s: ProgramSettings): GeneratedProgram {
  const weekdays = [...new Set(s.weekdays)].sort();
  const perWeek = Math.max(1, weekdays.length);
  const { split, days } = chooseSplit(s.level, perWeek);
  const variation = s.variation ?? 0;
  const count = EXERCISES_PER_DAY[s.level];

  const generated = days.map((dayName): GeneratedDay => {
    const used = new Set<string>();
    const exercises: GeneratedExercise[] = [];
    for (const slot of DAYS[dayName]) {
      if (exercises.length >= count) break;
      const slug = pick(slot, s.equipment, used, variation, s.avoid);
      if (!slug) continue;
      used.add(slug);
      const isMain = !!slot.main;
      const [repsMin, repsMax] = repRange(slug, s.level, s.goal, isMain);
      exercises.push({
        slug,
        sets: SETS[s.level][isMain ? "main" : "acc"],
        repsMin,
        repsMax,
        restSec: REST[s.goal][isMain ? "main" : "acc"],
        weightKg: estimateStartWeight(slug, s),
      });
    }
    // Vähäisillä välineillä päivä voi jäädä vajaaksi: täydennetään keskivartalo- ja kehonpainoliikkeillä.
    for (const slug of FILL) {
      if (exercises.length >= Math.min(count, 5)) break;
      if (used.has(slug) || s.avoid?.includes(slug)) continue;
      used.add(slug);
      const [repsMin, repsMax] = repRange(slug, s.level, s.goal, false);
      exercises.push({ slug, sets: SETS[s.level].acc, repsMin, repsMax, restSec: REST[s.goal].acc, weightKg: null });
    }
    if (s.goal === "yleiskunto") {
      const slug = pick({ c: P.conditioning }, s.equipment, used, variation, s.avoid);
      if (slug) {
        if (exercises.length >= count) exercises.pop();
        exercises.push({ slug, sets: 3, repsMin: 10, repsMax: 15, restSec: 45, weightKg: estimateStartWeight(slug, s) });
      }
    }
    return { name: DAY_LABEL[dayName] ?? dayName, exercises };
  });

  // Sarjamäärät suositusten mukaisiksi lihasryhmittäin (#48)
  const mains = generated.map((_, di) => new Set(DAYS[days[di]].filter((sl) => sl.main).flatMap((sl) => sl.c)));
  balanceSets({ weekdays, days: generated }, s.level, (di, slug) => mains[di].has(slug));

  const levelLabel = LEVEL_INFO[s.level].label;
  return {
    name: `${split} ${perWeek}×/vko · ${GOAL_INFO[s.goal].label} · ${levelLabel}`,
    split,
    days: generated,
  };
}

/** Vaihtoehdot liikkeelle: saman liikemallin liikkeet, jotka välineillä onnistuvat. */
export function alternativesFor(slug: string, equipment: string[], avoid: string[] = []): string[] {
  const out = new Set<string>();
  for (const group of PATTERNS) if (group.includes(slug)) group.forEach((g) => out.add(g));
  out.delete(slug);
  return [...out].filter((g) => {
    const e = EXERCISES.find((x) => x.slug === g);
    return e && canDo(e, equipment) && !avoid.includes(g);
  });
}
