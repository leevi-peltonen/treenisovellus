/**
 * Generaattorin ja progression tarvitsemat lisätiedot liikkeistä:
 * liikemalli, kuormatyyppi, painonnostoaskel ja aloituspainon suhde kehonpainoon.
 */
import { EXERCISES, equipmentOf, type ExerciseInfo } from "../data/exercises";
import { availableWeights, nearestWeight, type Inventory } from "./inventory";
import { customBySlug } from "../data/customExercises";

export type Load = "levytanko" | "kasipaino" | "kahvakuula" | "kehonpaino";
export type Unit = "toistot" | "sekunnit";

export interface ExerciseMeta {
  load: Load;
  unit: Unit;
  /** Moninivelliike, jota tehdään raskaammin. */
  compound: boolean;
  /** Painonnostoaskel kg (käsipainoissa per käsi). */
  step: number;
  /** Aloittelijan aloituspaino suhteessa kehonpainoon (käsipainoissa per käsi). */
  startRatio?: number;
  /** Ylävartalon liike (vaikuttaa naisten aloituspainoarvioon). */
  upper: boolean;
  conditioning?: boolean;
}

const M = (load: Load, compound: boolean, upper: boolean, startRatio?: number, extra: Partial<ExerciseMeta> = {}): ExerciseMeta => ({
  load,
  unit: "toistot",
  compound,
  upper,
  startRatio,
  step: load === "levytanko" ? 2.5 : load === "kasipaino" ? 2 : load === "kahvakuula" ? 4 : 0,
  ...extra,
});

export const META: Record<string, ExerciseMeta> = {
  kyykky: M("kehonpaino", true, false),
  takakyykky: M("levytanko", true, false, 0.5),
  sumokyykky: M("kahvakuula", true, false, 0.2),
  maastaveto: M("levytanko", true, false, 0.6),
  "romanialainen-maastaveto": M("levytanko", true, false, 0.4),
  askelkyykky: M("kasipaino", true, false, 0.08),
  pakaranosto: M("kehonpaino", false, false),
  pohjenousu: M("kasipaino", false, false, 0.15),
  penkkipunnerrus: M("levytanko", true, true, 0.4),
  kasipainopenkki: M("kasipaino", true, true, 0.15),
  punnerrus: M("kehonpaino", true, true),
  dipit: M("kehonpaino", true, true),
  leuanveto: M("kehonpaino", true, true),
  kulmasoutu: M("levytanko", true, true, 0.35),
  "takaolkapaa-vipunosto": M("kasipaino", false, true, 0.04, { step: 1 }),
  superman: M("kehonpaino", false, true),
  pystypunnerrus: M("levytanko", true, true, 0.25),
  "vipunosto-sivulle": M("kasipaino", false, true, 0.05, { step: 1 }),
  "vipunosto-eteen": M("kasipaino", false, true, 0.05, { step: 1 }),
  hauiskaanto: M("kasipaino", false, true, 0.1),
  vasarakaanto: M("kasipaino", false, true, 0.1),
  "ojentajapunnerrus-paan-yli": M("kasipaino", false, true, 0.12),
  lankku: M("kehonpaino", false, false, undefined, { unit: "sekunnit" }),
  vatsarutistus: M("kehonpaino", false, false),
  "jalkojen-nosto": M("kehonpaino", false, false),
  "venalainen-kierto": M("kehonpaino", false, false),
  vuorikiipeilija: M("kehonpaino", false, false, undefined, { conditioning: true }),
  haarahyppy: M("kehonpaino", false, false, undefined, { conditioning: true }),
  burpee: M("kehonpaino", false, false, undefined, { conditioning: true }),
  kahvakuulaheilautus: M("kahvakuula", true, false, 0.2, { conditioning: true }),
  // Kotitreeni (#44). Kuminauhaliikkeet ovat kuormatyypiltään kehonpainoliikkeitä: progressio toistoina.
  "goblet-kyykky": M("kasipaino", true, false, 0.12),
  "bulgarialainen-askelkyykky": M("kasipaino", true, false, 0.06),
  kasipainomaastaveto: M("kasipaino", true, false, 0.15),
  lattiapunnerrus: M("kasipaino", true, true, 0.14),
  kasipainopystypunnerrus: M("kasipaino", true, true, 0.1),
  "yhden-kaden-soutu": M("kasipaino", true, true, 0.15),
  nauhasoutu: M("kehonpaino", false, true),
  "face-pull": M("kehonpaino", false, true),
  "rintapunnerrus-nauhalla": M("kehonpaino", false, true),
  "pallof-punnerrus": M("kehonpaino", false, false),
  nauhahauiskaanto: M("kehonpaino", false, true),
  nauhaojentaja: M("kehonpaino", false, true),
  // Ryhti ja keskivartalo (#86)
  "kuollut-karpanen": M("kehonpaino", false, false),
  lintukoira: M("kehonpaino", false, false),
  kylkilankku: M("kehonpaino", false, false, undefined, { unit: "sekunnit" }),
  "yhden-jalan-pakaranosto": M("kehonpaino", false, false),
  simpukka: M("kehonpaino", false, false),
  "sivuaskeleet-nauhalla": M("kehonpaino", false, false),
  "nauhan-erotteluveto": M("kehonpaino", false, true),
  "kahvakuulan-halo": M("kahvakuula", false, true, 0.07),
};

const FALLBACK: ExerciseMeta = M("kehonpaino", false, false);

export function metaFor(slug: string): ExerciseMeta {
  const known = META[slug];
  if (known) return known;
  // Omat liikkeet (#11): kuormatyyppi ja yksikkö tulevat liikkeen tiedoista.
  const own = customBySlug(slug);
  return own ? M(own.load, false, false, undefined, { unit: own.unit }) : FALLBACK;
}

/** Tehdäänkö liike lisäpainolla (tanko, käsipainot tai kahvakuula). */
export const isWeighted = (slug: string) => metaFor(slug).load !== "kehonpaino";
/** Mitataanko liike sekunteina toistojen sijaan (esim. lankku). */
export const isTimed = (slug: string) => metaFor(slug).unit === "sekunnit";
/** Yksikön näyttöteksti. Älä vertaa tulosta: käytä `isTimed`-funktiota. */
export const unitLabel = (slug: string) => (metaFor(slug).unit === "sekunnit" ? "s" : "toistoa");

/** Välineet, joita liikepankin liikkeet käyttävät (kehonpaino on aina käytettävissä). */
export const EQUIPMENT = ["Levytanko", "penkki", "Käsipainot", "Kahvakuula", "Leuanvetotanko", "Dippitanko", "Kuminauha"] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  Levytanko: "Levytanko",
  penkki: "Penkki",
  Käsipainot: "Käsipainot",
  Kahvakuula: "Kahvakuula",
  Leuanvetotanko: "Leuanvetotanko",
  Dippitanko: "Dippitanko",
  Kuminauha: "Kuminauha",
};

export function canDo(e: ExerciseInfo, available: readonly string[]): boolean {
  return equipmentOf(e).every((part) => part === "Kehonpaino" || available.includes(part));
}

const BY_SLUG = new Map(EXERCISES.map((e) => [e.slug, e]));
export const exerciseBySlug = (slug: string): ExerciseInfo | undefined => BY_SLUG.get(slug) ?? customBySlug(slug);

/**
 * Pyöristää painon liikkeen painonnostoaskeleeseen (`ExerciseMeta.step`). Jos välinevarasto
 * annetaan, tulos on aina paino, jonka omilla välineillä saa tehtyä (#37). Ilman varastoa
 * alaraja on tyhjä tanko 20 kg, kevein järkevä kahvakuula 8 kg ja käsipainoissa yksi askel.
 */
export function roundWeight(slug: string, kg: number, inv?: Inventory | null): number {
  const { load, step } = metaFor(slug);
  const own = inv ? availableWeights(load, inv) : null;
  if (own && own.length > 0) return nearestWeight(own, kg);
  if (step <= 0) return Math.round(kg * 2) / 2;
  const min = load === "levytanko" ? 20 : load === "kahvakuula" ? 8 : step;
  return Math.max(min, Math.round(kg / step) * step);
}
