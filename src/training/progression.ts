/**
 * Automaattinen progressio (tuplaprogressio):
 * - Kun kaikki sarjat menevät toistoalueen ylärajaan, paino nousee ja toistot palaavat alarajaan.
 * - Muuten paino pysyy ja tavoitteena on yksi toisto lisää per sarja.
 * - Jos alaraja jää kahdesti peräkkäin saavuttamatta samalla painolla, paino kevenee ~10 %.
 * - Kehonpainoliikkeissä toistot nousevat, aikaliikkeissä sekunnit.
 * - Jos omilla välineillä ei saa raskaampaa painoa (#37), progressio jatkuu toistoilla,
 *   sitten sarjoilla ja lopulta hitaammalla tempolla.
 */
import { metaFor, roundWeight } from "./meta";
import { availableWeights, nextWeightDown, nextWeightUp, type Inventory } from "./inventory";

export interface LoggedSet {
  reps: number;
  weightKg: number | null;
}

export interface Target {
  sets: number;
  repsMin: number;
  repsMax: number;
  weightKg: number | null;
}

export type Advice = "aloitus" | "nosta" | "pida" | "kevenna" | "lisaa-toistoja";

export interface Suggestion {
  /** Ehdotus jokaiselle sarjalle. */
  sets: LoggedSet[];
  advice: Advice;
  /** Lyhyt selitys käyttäjälle. */
  note: string;
}

/** Tilanne, jossa ehdotus tehdään: välineet ym. Kaikki kentät ovat valinnaisia. */
export interface SuggestContext {
  inventory?: Inventory | null;
}

/** Kuinka monta toistoa toistoalueen ylärajan yli mennään, kun paino ei voi enää nousta. */
export const capReps = (repsMax: number) => repsMax + Math.max(3, Math.round(repsMax * 0.5));
/** Kuinka monta sarjaa ohjelman sarjamäärän päälle lisätään, kun toistotkin ovat täynnä. */
export const EXTRA_SETS = 2;

const topWeight = (sets: LoggedSet[]) => Math.max(0, ...sets.map((s) => s.weightKg ?? 0));
const fmt = (kg: number) => `${String(kg).replace(".", ",")} kg`;

/**
 * @param target ohjelman tavoite
 * @param history aiemmat kerrat uusimmasta vanhimpaan, kunkin kerran sarjat järjestyksessä
 * @param ctx välineet ym. lisätiedot
 */
export function suggest(slug: string, target: Target, history: LoggedSet[][], ctx: SuggestContext = {}): Suggestion {
  const m = metaFor(slug);
  const last = history[0];
  const inv = ctx.inventory ?? null;
  const weights = inv ? availableWeights(m.load, inv) : null;
  const range = (reps: number, weightKg: number | null, n = target.sets) => Array.from({ length: n }, () => ({ reps, weightKg }));

  if (!last || last.length === 0) {
    const start = target.weightKg && inv ? roundWeight(slug, target.weightKg, inv) : target.weightKg;
    return {
      sets: range(target.repsMin, start),
      advice: "aloitus",
      note:
        m.load === "kehonpaino"
          ? "Ensimmäinen kerta: tee niin monta kuin hyvällä tekniikalla menee."
          : target.weightKg
            ? "Arvioitu aloituspaino. Säädä, jos tuntuu liian kevyeltä tai raskaalta."
            : `Ensimmäinen kerta: valitse paino, jolla jaksat noin ${target.repsMax} toistoa.`,
    };
  }

  // Kehonpaino- ja aikaliikkeet: toistot/sekunnit nousevat.
  if (m.load === "kehonpaino") {
    const inc = m.unit === "sekunnit" ? 5 : 1;
    const sets = Array.from({ length: target.sets }, (_, i) => {
      const prev = last[Math.min(i, last.length - 1)].reps;
      return { reps: Math.max(target.repsMin, prev + inc), weightKg: null };
    });
    return {
      sets,
      advice: "lisaa-toistoja",
      note: m.unit === "sekunnit" ? "Yritä pitää 5 sekuntia pidempään kuin viimeksi." : "Yritä tehdä yksi toisto enemmän kuin viimeksi.",
    };
  }

  const w = topWeight(last);
  // Seuraava paino ylöspäin: omista painoista, tai ilman varastoa askeleen verran.
  const up = (() => {
    if (w <= 0) return null;
    if (weights) return nextWeightUp(weights, w);
    const next = roundWeight(slug, w + m.step);
    return next > w ? next : w + m.step;
  })();
  const capped = w > 0 && up === null;
  const repTop = capped ? capReps(target.repsMax) : target.repsMax;
  const nSets = capped ? Math.max(target.sets, last.length) : target.sets;

  const atWeight = last.filter((s) => (s.weightKg ?? 0) >= w);
  const allTop = atWeight.length >= target.sets && atWeight.every((s) => s.reps >= target.repsMax);
  if (allTop && up !== null) {
    return { sets: range(target.repsMin, up), advice: "nosta", note: `Kaikki sarjat menivät ylärajaan: paino nousee ${fmt(up)}.` };
  }
  if (allTop && capped) return cappedProgression(slug, target, last, w, weights?.length === 1);

  const failed = (sets: LoggedSet[] | undefined, weight: number) =>
    !!sets && topWeight(sets) === weight && sets.some((s) => (s.weightKg ?? 0) >= weight && s.reps < target.repsMin);
  if (w > 0 && failed(last, w) && failed(history[1], w)) {
    const tenPct = roundWeight(slug, w * 0.9, inv);
    const nw = weights ? (tenPct < w ? tenPct : nextWeightDown(weights, w)) : tenPct < w ? tenPct : Math.max(0, w - m.step);
    if (nw === null)
      return {
        sets: range(target.repsMin, w, nSets),
        advice: "pida",
        note: `Kevyempää painoa ei ole: tee ${target.repsMin} toistoa hyvällä tekniikalla ja nouse siitä uudelleen.`,
      };
    return {
      sets: range(target.repsMin, nw),
      advice: "kevenna",
      note: `Alaraja jäi kahdesti vajaaksi: kevennetään ${fmt(nw)} ja noustaan uudelleen.`,
    };
  }

  const sets = Array.from({ length: nSets }, (_, i) => {
    const prev = last[Math.min(i, last.length - 1)];
    const reps = (prev.weightKg ?? 0) >= w ? Math.min(repTop, Math.max(target.repsMin, prev.reps + 1)) : target.repsMin;
    return { reps, weightKg: w || target.weightKg };
  });
  return {
    sets,
    advice: "pida",
    note: capped ? `${capReason(w, weights?.length === 1)}: tavoitteena yksi toisto enemmän sarjaan.` : `Sama paino ${fmt(w)}, tavoitteena yksi toisto enemmän sarjaan.`,
  };
}

const capReason = (w: number, fixed: boolean) =>
  fixed ? `Kiinteä ${fmt(w)} paino` : `${fmt(w)} on suurin paino, jonka omilla välineillä saa`;

/**
 * Paino ei voi nousta: ensin toistot nousevat ylärajan yli, sitten tulee lisäsarja ja lopulta
 * hitaampi tempo. Jokainen vaihe kerrotaan tekstinä.
 */
function cappedProgression(slug: string, target: Target, last: LoggedSet[], w: number, fixed: boolean): Suggestion {
  const cap = capReps(target.repsMax);
  const reason = capReason(w, fixed);
  const minReps = Math.min(...last.map((s) => s.reps));
  const n = Math.max(target.sets, last.length);
  if (minReps < cap) {
    const sets = Array.from({ length: n }, (_, i) => ({ reps: Math.min(cap, (last[Math.min(i, last.length - 1)]?.reps ?? target.repsMax) + 1), weightKg: w }));
    return { sets, advice: "lisaa-toistoja", note: `${reason}: lisätään toisto per sarja (enintään ${cap} ${metaFor(slug).unit === "sekunnit" ? "s" : "toistoa"}).` };
  }
  if (n < target.sets + EXTRA_SETS) {
    return {
      sets: Array.from({ length: n + 1 }, () => ({ reps: target.repsMax, weightKg: w })),
      advice: "lisaa-toistoja",
      note: `${reason} ja toistot ovat täynnä: lisätään sarja (${n + 1} sarjaa).`,
    };
  }
  return {
    sets: Array.from({ length: n }, () => ({ reps: target.repsMax, weightKg: w })),
    advice: "pida",
    note: `${reason}, toistot ja sarjat ovat täynnä: hidasta laskuvaihe 3–4 sekuntiin tai vaihda vaikeampaan liikkeeseen.`,
  };
}
