/** Päivän venyttelyehdotukset Tänään-näkymään. */
import { EXERCISES, type MuscleGroup } from "../data/exercises";
import { isoWeekday } from "../training/dates";
import type { RoutineType } from "./generator";
import type { StretchGoal, StretchSession } from "./repo";
import { goalProgress } from "./stats";

export interface StretchSuggestion {
  type: RoutineType;
  minutes: number;
  /** Miksi tätä ehdotetaan, näytetään käyttäjälle. */
  reason: string;
  /** Tehty jo tänään. */
  done: boolean;
}

/** Liikkeiden lihasryhmät (treenin jälkeen ja lämmittely painottavat näitä). */
export function muscleGroupsOf(slugs: readonly string[]): MuscleGroup[] {
  return [...new Set(slugs.map((s) => EXERCISES.find((e) => e.slug === s)?.muscleGroup).filter((g): g is MuscleGroup => !!g))];
}

/**
 * Päivän ehdotukset: treenipäivänä lämmittely ennen ja venyttely treenin jälkeen, lepopäivänä
 * lantion asento (kunnes viikon tavoite on täynnä tai testi suosittelee) tai iltavenyttely,
 * ja työpäivinä aina taukojumppa.
 */
export function suggestStretching(input: {
  today: string;
  isTrainingDay: boolean;
  trainedToday: boolean;
  goal: StretchGoal;
  sessions: readonly Pick<StretchSession, "date" | "routineType" | "durationSec">[];
  /** Liikkuvuustesti viittaa lantion etukallistumaan. */
  pelvisFlag?: boolean;
}): StretchSuggestion[] {
  const { today, goal, sessions } = input;
  const doneToday = new Set(sessions.filter((s) => s.date === today).map((s) => s.routineType));
  const out: StretchSuggestion[] = [];
  const push = (type: RoutineType, minutes: number, reason: string) => out.push({ type, minutes, reason, done: doneToday.has(type) });

  if (input.trainedToday) push("treenin-jalkeen", 5, "Treeni on tehty: venyttele treenatut lihakset.");
  else if (input.isTrainingDay) push("lammittely", 5, "Ennen treeniä: herättele nivelet ja lihakset.");

  const progress = goalProgress(sessions, goal, today);
  const pelvisLeft = progress.pelvis < progress.pelvisGoal;
  if (!input.isTrainingDay || input.trainedToday) {
    if (pelvisLeft || input.pelvisFlag)
      push(
        "lantion-asento",
        10,
        input.pelvisFlag
          ? "Liikkuvuustesti viittaa lantion etukallistumaan: venytä lonkankoukistajat ja aktivoi pakarat."
          : `Viikon tavoite: ${progress.pelvis}/${progress.pelvisGoal} lantion asento -rutiinia.`,
      );
    else push("iltavenyttely", 10, "Viikon lantiotavoite on täynnä: rauhallinen iltavenyttely.");
  }
  if (goal.breaksOnWorkdays && isoWeekday(today) <= 5) push("taukojumppa", 3, "Työpäivä: nouse tuolilta muutaman kerran päivässä.");
  return out;
}
