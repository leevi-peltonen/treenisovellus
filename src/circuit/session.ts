/**
 * Ohjatun kuntopiirin aikajana (#90): alun valmistautuminen, työ- ja lepojaksot sekä
 * kierrosten väliset tauot peräkkäisinä vaiheina.
 */
import type { Circuit } from "./generator";

/** Valmistautumisaika ennen ensimmäistä työjaksoa (s). */
export const GET_READY_SECONDS = 10;

export type PhaseKind = "valmistaudu" | "tyo" | "lepo" | "kierroslepo";

export interface CircuitPhase {
  kind: PhaseKind;
  seconds: number;
  /** Asema, jota vaihe koskee: työssä tehtävä liike, levossa seuraava liike. */
  station: number;
  /** Kierros (0-pohjainen), johon asema kuuluu. */
  round: number;
}

/** Piirin vaiheet alusta loppuun. */
export function buildPhases(c: Circuit): CircuitPhase[] {
  if (c.stations.length === 0) return [];
  const out: CircuitPhase[] = [{ kind: "valmistaudu", seconds: GET_READY_SECONDS, station: 0, round: 0 }];
  for (let r = 0; r < c.rounds; r++) {
    c.stations.forEach((_, s) => {
      out.push({ kind: "tyo", seconds: c.work, station: s, round: r });
      const lastStation = s === c.stations.length - 1;
      if (!lastStation) out.push({ kind: "lepo", seconds: c.rest, station: s + 1, round: r });
      else if (r < c.rounds - 1) out.push({ kind: "kierroslepo", seconds: c.roundRest, station: 0, round: r + 1 });
    });
  }
  return out;
}

/** Jäljellä oleva aika, kun vaiheessa `index` on kulunut `elapsed` s. */
export function remainingSeconds(phases: readonly CircuitPhase[], index: number, elapsed: number): number {
  let total = Math.max(0, (phases[index]?.seconds ?? 0) - elapsed);
  for (let i = index + 1; i < phases.length; i++) total += phases[i].seconds;
  return total;
}

/** Työjakso lasketaan tehdyksi, kun siitä on tehty vähintään puolet (myös ohitettaessa). */
export const countsAsDone = (p: CircuitPhase, elapsed: number) => p.kind === "tyo" && elapsed >= p.seconds / 2;

export interface CircuitSummary {
  /** Tehdyt työjaksot. */
  intervals: number;
  /** Täydet kierrokset. */
  rounds: number;
  durationSec: number;
}

/** Yhteenveto tehdyistä työjaksoista (vaiheiden indeksit) ja aktiivisesta ajasta. */
export function summarizeCircuit(c: Circuit, phases: readonly CircuitPhase[], done: ReadonlySet<number>, activeSeconds: number): CircuitSummary {
  const perRound = new Map<number, number>();
  let intervals = 0;
  for (const i of done) {
    const p = phases[i];
    if (p?.kind !== "tyo") continue;
    intervals++;
    perRound.set(p.round, (perRound.get(p.round) ?? 0) + 1);
  }
  const rounds = [...perRound.values()].filter((n) => n >= c.stations.length).length;
  return { intervals, rounds, durationSec: Math.round(activeSeconds) };
}
