/**
 * Automaattinen progressio (tuplaprogressio):
 * - Kun kaikki sarjat menevät toistoalueen ylärajaan, paino nousee ja toistot palaavat alarajaan.
 * - Muuten paino pysyy ja tavoitteena on yksi toisto lisää per sarja.
 * - Jos alaraja jää kahdesti peräkkäin saavuttamatta samalla painolla, paino kevenee ~10 %.
 * - Kehonpainoliikkeissä toistot nousevat, aikaliikkeissä sekunnit.
 */
import { metaFor, roundWeight } from "./meta";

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

const topWeight = (sets: LoggedSet[]) => Math.max(0, ...sets.map((s) => s.weightKg ?? 0));
const fmt = (kg: number) => `${String(kg).replace(".", ",")} kg`;

/**
 * @param target ohjelman tavoite
 * @param history aiemmat kerrat uusimmasta vanhimpaan, kunkin kerran sarjat järjestyksessä
 */
export function suggest(slug: string, target: Target, history: LoggedSet[][]): Suggestion {
  const m = metaFor(slug);
  const last = history[0];
  const range = (reps: number, weightKg: number | null) =>
    Array.from({ length: target.sets }, () => ({ reps, weightKg }));

  if (!last || last.length === 0) {
    return {
      sets: range(target.repsMin, target.weightKg),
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
  const atWeight = last.filter((s) => (s.weightKg ?? 0) >= w);
  const allTop = atWeight.length >= target.sets && atWeight.every((s) => s.reps >= target.repsMax);
  if (allTop && w > 0) {
    const next = roundWeight(slug, w + m.step);
    const nw = next > w ? next : w + m.step;
    return { sets: range(target.repsMin, nw), advice: "nosta", note: `Kaikki sarjat menivät ylärajaan: paino nousee ${fmt(nw)}.` };
  }

  const failed = (sets: LoggedSet[] | undefined, weight: number) =>
    !!sets && topWeight(sets) === weight && sets.some((s) => (s.weightKg ?? 0) >= weight && s.reps < target.repsMin);
  if (w > 0 && failed(last, w) && failed(history[1], w)) {
    const lighter = roundWeight(slug, w * 0.9);
    const nw = lighter < w ? lighter : Math.max(0, w - m.step);
    return {
      sets: range(target.repsMin, nw),
      advice: "kevenna",
      note: `Alaraja jäi kahdesti vajaaksi: kevennetään ${fmt(nw)} ja noustaan uudelleen.`,
    };
  }

  const sets = Array.from({ length: target.sets }, (_, i) => {
    const prev = last[Math.min(i, last.length - 1)];
    const reps = (prev.weightKg ?? 0) >= w ? Math.min(target.repsMax, Math.max(target.repsMin, prev.reps + 1)) : target.repsMin;
    return { reps, weightKg: w || target.weightKg };
  });
  return { sets, advice: "pida", note: `Sama paino ${fmt(w)}, tavoitteena yksi toisto enemmän sarjaan.` };
}
