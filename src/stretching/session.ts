/**
 * Ohjatun venyttelyn aikajana: rutiinista lasketaan askeleet (venytys ja puoli), joista
 * jokainen alkaa siirtymällä asentoon ja jatkuu pidolla tai toistoilla.
 */
import { stretchBySlug, type StretchInfo } from "../data/stretches";
import { repSeconds, TRANSITION_SECONDS, type Routine, type RoutineItem } from "./generator";

export type Side = "vasen" | "oikea";

export interface SessionStep {
  /** Kohta rutiinissa. */
  item: number;
  slug: string;
  stretch: StretchInfo;
  side: Side | null;
  /** Siirtymä asentoon (s). */
  transition: number;
  /** Pidon tai toistojen kesto (s). */
  active: number;
  /** Toistoliikkeissä toistojen määrä, pidoissa null. */
  reps: number | null;
  /** Yhden toiston kesto (s), toistolaskuria varten. */
  repSeconds: number;
}

/** Puolet, joille venytys tehdään. */
export function sidesFor(slug: string): (Side | null)[] {
  return stretchBySlug(slug)?.sides === "molemmat" ? ["vasen", "oikea"] : [null];
}

/** Rutiinin askeleet: toispuoliset venytykset kummallekin puolelle peräkkäin. */
export function buildSteps(items: readonly RoutineItem[]): SessionStep[] {
  return items.flatMap((it, item) => {
    const stretch = stretchBySlug(it.slug);
    if (!stretch) return [];
    const rs = repSeconds(it.slug);
    const reps = "reps" in it.dose ? it.dose.reps : null;
    const active = "seconds" in it.dose ? it.dose.seconds : it.dose.reps * rs;
    return sidesFor(it.slug).map((side) => ({ item, slug: it.slug, stretch, side, transition: TRANSITION_SECONDS, active, reps, repSeconds: rs }));
  });
}

export const stepSeconds = (s: SessionStep) => s.transition + s.active;

/** Jäljellä oleva aika koko rutiinissa, kun askeleessa `index` on kulunut `elapsed` s. */
export function remainingSeconds(steps: readonly SessionStep[], index: number, elapsed: number): number {
  let total = Math.max(0, (steps[index] ? stepSeconds(steps[index]) : 0) - elapsed);
  for (let i = index + 1; i < steps.length; i++) total += stepSeconds(steps[i]);
  return total;
}

export type StepPhase = { kind: "siirtyma"; left: number } | { kind: "pito"; left: number } | { kind: "toistot"; rep: number; left: number };

/** Askeleen tila hetkellä `elapsed`: siirtymä, pito (jäljellä s) tai toisto (n/määrä). */
export function stepPhase(step: SessionStep, elapsed: number): StepPhase {
  if (elapsed < step.transition) return { kind: "siirtyma", left: step.transition - elapsed };
  const t = elapsed - step.transition;
  const left = Math.max(0, step.active - t);
  if (step.reps === null) return { kind: "pito", left };
  return { kind: "toistot", rep: Math.min(step.reps, Math.floor(t / step.repSeconds) + 1), left };
}

/** Askel lasketaan tehdyksi, kun siitä on tehty vähintään puolet (ohitettu ei kirjaudu). */
export function countsAsDone(step: SessionStep, elapsed: number): boolean {
  return elapsed >= step.transition + step.active / 2;
}

/** Yhteenveto rutiinista kirjausta varten: tehdyt venytykset (uniikit, rutiinin järjestyksessä) ja kesto. */
export function summarize(steps: readonly SessionStep[], doneSteps: ReadonlySet<number>, elapsedSec: number) {
  const done = [...new Set(steps.filter((_, i) => doneSteps.has(i)).map((s) => s.slug))];
  return { stretches: done, durationSec: Math.round(elapsedSec) };
}

/** Yhden venytyksen "Kokeile"-rutiini oletuspidolla. */
export function singleRoutine(slug: string): Routine | null {
  const s = stretchBySlug(slug);
  if (!s) return null;
  const items = [{ slug, dose: s.dose }];
  const total = buildSteps(items).reduce((n, st) => n + stepSeconds(st), 0);
  return { type: "yksittainen", minutes: Math.ceil(total / 60), items, totalSeconds: total };
}
