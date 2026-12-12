/**
 * Tempo ja metronomi (#89). Tempo kirjoitetaan neljänä lukuna sekunteina:
 * laskuvaihe – pito ala-asennossa – nostovaihe – pito yläasennossa, esim. 3-1-1-0.
 */

export type Tempo = [number, number, number, number];

/** Kun paino, toistot ja sarjat ovat täynnä, progressio jatkuu hitaammalla laskuvaiheella. */
export const SLOW_TEMPO = "3-1-1-0";
/** Käsin käynnistetyn metronomin oletus. */
export const DEFAULT_TEMPO = "2-0-1-0";

export const PHASE_LABELS = ["Alas", "Pito", "Ylös", "Pito"] as const;

/** Lukee tempon merkkijonosta. Virheellinen tempo palauttaa null. */
export function parseTempo(s: string | null | undefined): Tempo | null {
  if (!s) return null;
  const parts = s.split("-").map((p) => Number(p.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 10)) return null;
  if (parts[0] + parts[2] <= 0) return null;
  return parts as Tempo;
}

export const repSeconds = (t: Tempo) => t[0] + t[1] + t[2] + t[3];

export interface MetronomeState {
  /** Monesko toisto on menossa (1 = ensimmäinen). */
  rep: number;
  /** Vaihe 0–3 (alas, pito, ylös, pito). */
  phase: number;
  /** Vaiheen eteneminen 0–1. */
  progress: number;
  /** Liikkeen asento 0 = yläasento, 1 = ala-asento (visuaalista palkkia varten). */
  depth: number;
}

/** Metronomin tila hetkellä `elapsed` (s). Nollan mittaiset vaiheet ohitetaan. */
export function metronomeAt(t: Tempo, elapsed: number): MetronomeState {
  const cycle = repSeconds(t);
  const rep = Math.floor(elapsed / cycle) + 1;
  let x = elapsed % cycle;
  for (let phase = 0; phase < 4; phase++) {
    if (t[phase] > 0 && x < t[phase]) {
      const progress = x / t[phase];
      const depth = phase === 0 ? progress : phase === 1 ? 1 : phase === 2 ? 1 - progress : 0;
      return { rep, phase, progress, depth };
    }
    x -= t[phase];
  }
  return { rep, phase: 3, progress: 1, depth: 0 };
}
