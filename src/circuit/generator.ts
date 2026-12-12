/**
 * Kuntopiirin generaattori (#90). Puhdas funktio: kestosta, tasosta ja välineistä syntyy
 * intervallipiiri (työ/lepo-ajat, asemat ja kierrokset). Piiri on erillään voimaohjelmasta,
 * joten se ei vaikuta voimaliikkeiden progressioon.
 */
import { EXERCISES, type ExerciseInfo } from "../data/exercises";
import { canDo } from "../training/meta";
import { LEVEL_INFO, type Level } from "../training/generator";

export { LEVEL_INFO };

/** Piirin kestovaihtoehdot minuutteina. */
export const CIRCUIT_MINUTES = [10, 15, 20] as const;

/** Aseman rooli piirissä: vuorotellaan sykettä, jalkoja, työntöä, vetoa ja keskivartaloa. */
export type StationRole = "syke" | "jalat" | "tyonto" | "veto" | "keskivartalo";

interface PoolEntry {
  slug: string;
  /** Kelpaa, jos jokin näistä välineistä on (esim. goblet-kyykky kahvakuulalla tai käsipainolla). */
  anyOf?: string[];
  /** Vain keskitasolle ja kokeneelle (esim. burpee). */
  hard?: boolean;
}

/**
 * Piiriin sopivat liikkeet rooleittain. Mukana vain liikkeitä, joita voi tehdä
 * vuorotahtiin ilman puolen vaihtoa ja kevyelläkin välineellä (esim. 5 kg kahvakuula).
 */
export const CIRCUIT_POOL: Record<StationRole, PoolEntry[]> = {
  syke: [
    { slug: "kahvakuulaheilautus" },
    { slug: "haarahyppy" },
    { slug: "vuorikiipeilija" },
    { slug: "burpee", hard: true },
  ],
  jalat: [
    { slug: "goblet-kyykky", anyOf: ["Kahvakuula", "Käsipainot"] },
    { slug: "sumokyykky" },
    { slug: "sivuaskeleet-nauhalla" },
    { slug: "kyykky" },
    { slug: "pakaranosto" },
  ],
  tyonto: [
    { slug: "punnerrus" },
    { slug: "rintapunnerrus-nauhalla" },
    { slug: "kasipainopystypunnerrus" },
  ],
  veto: [
    { slug: "nauhasoutu" },
    { slug: "nauhan-erotteluveto" },
    { slug: "face-pull" },
    { slug: "superman" },
  ],
  keskivartalo: [
    { slug: "kahvakuulan-halo" },
    { slug: "lankku" },
    { slug: "venalainen-kierto" },
    { slug: "kuollut-karpanen" },
    { slug: "pallof-punnerrus" },
  ],
};

/**
 * Asemien järjestys asemamäärän mukaan: syke ja lihasvoima vuorottelevat, jotta sama
 * lihas ehtii palautua.
 */
const ORDER: Record<number, StationRole[]> = {
  4: ["syke", "jalat", "tyonto", "veto"],
  5: ["syke", "jalat", "tyonto", "veto", "keskivartalo"],
  6: ["syke", "jalat", "tyonto", "syke", "veto", "keskivartalo"],
};

/** Sallitut asemamäärät tasoittain; kesto sovitetaan asemien ja kierrosten yhdistelmällä. */
const STATION_COUNTS: Record<Level, number[]> = {
  aloittelija: [4, 5],
  keskitaso: [5, 6],
  kokenut: [5, 6],
};

/** Työ- ja lepoajat sekä kierrosten välinen tauko tasoittain (s). */
export const CIRCUIT_TIMING: Record<Level, { work: number; rest: number; roundRest: number }> = {
  aloittelija: { work: 30, rest: 30, roundRest: 60 },
  keskitaso: { work: 40, rest: 20, roundRest: 45 },
  kokenut: { work: 45, rest: 15, roundRest: 30 },
};

export interface CircuitStation {
  slug: string;
  role: StationRole;
}

export interface Circuit {
  level: Level;
  /** Pyydetty kesto (min). */
  minutes: number;
  work: number;
  rest: number;
  roundRest: number;
  rounds: number;
  stations: CircuitStation[];
}

export interface CircuitSettings {
  minutes: number;
  level: Level;
  /** Käytettävissä olevat välineet (Inventory.items). */
  equipment: readonly string[];
  /** Vaihtelu: eri luku tuottaa eri liikkeet (esim. päivämäärästä laskettu). */
  variation?: number;
  /** Liikkeet, joita käyttäjä ei halua (Jätä pois -merkinnät). */
  avoid?: readonly string[];
}

const bySlug = new Map(EXERCISES.map((e) => [e.slug, e]));

function usable(entry: PoolEntry, ex: ExerciseInfo, level: Level, equipment: readonly string[]): boolean {
  if (entry.hard && level === "aloittelija") return false;
  if (entry.anyOf) return entry.anyOf.some((e) => equipment.includes(e));
  return canDo(ex, equipment);
}

/** Roolin liikkeet, jotka käyvät tasolle ja omille välineille. */
export function candidatesFor(role: StationRole, level: Level, equipment: readonly string[], avoid: readonly string[] = []): string[] {
  return CIRCUIT_POOL[role]
    .filter((p) => {
      const ex = bySlug.get(p.slug);
      return ex && !avoid.includes(p.slug) && usable(p, ex, level, equipment);
    })
    .map((p) => p.slug);
}

/** Yhden kierroksen kesto ilman kierrosten välistä taukoa (s). */
const roundSeconds = (stations: number, work: number, rest: number) => stations * work + (stations - 1) * rest;

/** Koko piirin kesto sekunteina (ilman alun valmistautumista). */
export function circuitSeconds(c: Pick<Circuit, "rounds" | "stations" | "work" | "rest" | "roundRest">): number {
  return c.rounds * roundSeconds(c.stations.length, c.work, c.rest) + (c.rounds - 1) * c.roundRest;
}

/**
 * Tekee piirin: valitsee asemat ja kierrokset niin, että kesto osuu mahdollisimman lähelle
 * pyydettyä.
 */
export function generateCircuit(s: CircuitSettings): Circuit {
  const timing = CIRCUIT_TIMING[s.level];
  const target = s.minutes * 60;
  let best: Circuit | null = null;
  let bestDiff = Infinity;
  for (const count of STATION_COUNTS[s.level]) {
    const stations = pickStations(ORDER[count], s);
    const per = roundSeconds(stations.length, timing.work, timing.rest);
    if (per <= 0) continue;
    // Lähin kierrosmäärä pyydettyyn kestoon; vähintään yksi kierros.
    const rounds = Math.max(1, Math.round((target + timing.roundRest) / (per + timing.roundRest)));
    const c: Circuit = { level: s.level, minutes: s.minutes, ...timing, rounds, stations };
    const diff = Math.abs(circuitSeconds(c) - target);
    // Tasapelissä enemmän asemia (monipuolisempi piiri).
    if (diff <= bestDiff) {
      best = c;
      bestDiff = diff;
    }
  }
  return best ?? { level: s.level, minutes: s.minutes, ...timing, rounds: 1, stations: [] };
}

/** Valitsee jokaiseen rooliin liikkeen; vaihtelu kierrättää vaihtoehtoja. */
function pickStations(roles: StationRole[], s: CircuitSettings): CircuitStation[] {
  const variation = Math.max(0, Math.floor(s.variation ?? 0));
  const used = new Set<string>();
  const stations: CircuitStation[] = [];
  roles.forEach((role, i) => {
    const options = candidatesFor(role, s.level, s.equipment, s.avoid);
    // Sama rooli kahdesti (syke) saa eri liikkeen; vaihtelu siirtää aloituskohtaa.
    for (let k = 0; k < options.length; k++) {
      const slug = options[(variation + i + k) % options.length];
      if (!used.has(slug)) {
        used.add(slug);
        stations.push({ slug, role });
        return;
      }
    }
  });
  return stations;
}

/** Päivämäärästä laskettu vaihtelu: sama päivä tuottaa saman piirin. */
export function dailyVariation(date: string): number {
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return h;
}
