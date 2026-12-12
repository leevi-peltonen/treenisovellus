/**
 * Ryhtiosio (#87): sovellus lisää jokaisen treenin loppuun 1–2 lantion asentoa ja istumatyön
 * haittoja korjaavaa liikettä. Osio ei muuta tallennettua ohjelmaa, vaan lisätään päivän
 * suunnitelmaan, joten sen voi kytkeä päälle tai pois milloin tahansa.
 */
import { EXERCISES } from "../data/exercises";
import { canDo } from "./meta";
import { repRange, type Level } from "./generator";
import { getSetting, setSetting } from "./repo";
import { listMobilityResults, suggestsAnteriorTilt } from "../stretching/mobility";

/** Keskivartalo: alaselän notkon vastustus (anti-ekstensio) ja kylki. */
export const POSTURE_CORE = ["kuollut-karpanen", "lintukoira", "kylkilankku", "pallof-punnerrus"];
/** Pakarat ja lonkan loitontajat, jotka istuessa heikkenevät. */
export const POSTURE_HIP = ["pakaranosto", "simpukka", "sivuaskeleet-nauhalla", "yhden-jalan-pakaranosto"];

export const POSTURE_SETS = 2;
export const POSTURE_REST = 45;

export interface PostureItem {
  slug: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSec: number;
  weightKg: null;
}

/**
 * Päivän ryhtiliikkeet: yksi keskivartaloliike ja yksi pakaraliike. Päivän paikka ohjelmassa
 * vaihtaa liikettä, jotta eri treeneissä tulee eri liikkeet. Liike, joka on jo päivän
 * ohjelmassa tai vältettävä, ohitetaan.
 */
export function postureBlock(dayPosition: number, available: readonly string[], existing: readonly string[], level: Level | null, avoid: readonly string[] = []): PostureItem[] {
  const out: PostureItem[] = [];
  for (const list of [POSTURE_CORE, POSTURE_HIP]) {
    const options = list.filter((slug) => {
      const e = EXERCISES.find((x) => x.slug === slug);
      return e && canDo(e, available) && !existing.includes(slug) && !avoid.includes(slug);
    });
    if (options.length === 0) continue;
    const slug = options[Math.abs(dayPosition) % options.length];
    const [repsMin, repsMax] = repRange(slug, level ?? "aloittelija", "yleiskunto", false);
    out.push({ slug, sets: POSTURE_SETS, repsMin, repsMax, restSec: POSTURE_REST, weightKg: null });
  }
  return out;
}

export type PostureMode = "auto" | "on" | "off";
const KEY = "training.posture";

/** Ryhtiosion asetus: päällä, pois tai automaattinen (liikkuvuustestin mukaan). */
export async function getPostureMode(): Promise<PostureMode> {
  const v = await getSetting(KEY);
  return v === "on" || v === "off" ? v : "auto";
}

export async function setPostureMode(mode: PostureMode): Promise<void> {
  await setSetting(KEY, mode);
}

/** Automaattitilassa osio on päällä, jos viimeisin liikkuvuustesti viittaa lantion etukallistukseen. */
export function resolvePosture(mode: PostureMode, anteriorTilt: boolean): boolean {
  return mode === "on" || (mode === "auto" && anteriorTilt);
}

/** Onko ryhtiosio käytössä nyt. */
export async function postureEnabled(): Promise<boolean> {
  const mode = await getPostureMode();
  if (mode !== "auto") return mode === "on";
  try {
    const [latest] = await listMobilityResults();
    return resolvePosture(mode, latest ? suggestsAnteriorTilt(latest.answers) : false);
  } catch {
    return false;
  }
}
