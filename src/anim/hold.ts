import type { ExerciseAnimation } from "./types";

/** Yhden hengityksen kesto pidon aikana (s). Rauhallinen hengitys venytyksessä. */
export const BREATH_SECONDS = 5;

/** Pidettävän venytyksen vaiheiden kestot sekunteina. */
export interface HoldTiming {
  enter: number;
  hold: number;
  exit: number;
}

/**
 * Venytyksen kestot: sisääntulo ja paluu tulevat animaatiosta (tai `enterSeconds`-arvosta,
 * kun ohjattu venyttely venyttää sisääntulon siirtymäajan mittaiseksi), pito kutsujalta.
 */
export function holdTiming(anim: ExerciseAnimation, holdSeconds: number, enterSeconds?: number): HoldTiming {
  const [from, to] = anim.hold ?? [0.5, 0.5];
  return {
    enter: enterSeconds ?? from * anim.duration,
    hold: Math.max(0, holdSeconds),
    exit: (1 - to) * anim.duration,
  };
}

/** Koko kierroksen kesto: sisään, pito ja paluu. */
export function holdCycleSeconds(anim: ExerciseAnimation, holdSeconds: number): number {
  const t = holdTiming(anim, holdSeconds);
  return t.enter + t.hold + t.exit;
}

/**
 * Animaation kohta (0–1) ja hengitys (0–1) hetkellä `t` sekuntia venytyksen alusta.
 * Pidon aikana kohta etenee hitaasti pidon alusta loppuun (venytys syvenee) ja hengitys
 * aaltoilee. Ilman `hold`-kenttää animaatio on tavallinen toisto, jota ei pysäytetä.
 */
export function holdPose(
  anim: ExerciseAnimation,
  t: number,
  holdSeconds: number,
  enterSeconds?: number,
): { phase: number; breath: number } {
  if (!anim.hold) return { phase: (((t / anim.duration) % 1) + 1) % 1, breath: 0 };
  const [from, to] = anim.hold;
  const { enter, hold, exit } = holdTiming(anim, holdSeconds, enterSeconds);
  if (t < enter) return { phase: enter > 0 ? (t / enter) * from : from, breath: 0 };
  const inHold = t - enter;
  if (inHold < hold) {
    const wave = (1 - Math.cos((2 * Math.PI * inHold) / BREATH_SECONDS)) / 2;
    // Hengitys alkaa ja loppuu pehmeästi, jotta pidon reunoilla ei ole nykäystä.
    const fade = Math.min(1, inHold / 1.5, (hold - inHold) / 1.5);
    return { phase: from + (to - from) * (inHold / Math.max(hold, 1e-6)), breath: wave * fade };
  }
  const out = inHold - hold;
  return { phase: exit > 0 ? Math.min(1, to + (out / exit) * (1 - to)) : 1, breath: 0 };
}
