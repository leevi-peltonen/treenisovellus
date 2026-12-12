/** Venyttelyn tilastot: putki, viikon minuutit ja tavoitteen toteutuminen. */
import { addDays, isoWeekday, weekStart } from "../training/dates";
import type { StretchGoal, StretchSession } from "./repo";

type Session = Pick<StretchSession, "date" | "durationSec" | "routineType">;

/**
 * Montako päivää peräkkäin on venytelty. Putki on voimassa, vaikka tänään ei ole vielä
 * venytelty: silloin lasketaan eilisestä taaksepäin.
 */
export function streak(sessions: readonly Session[], today: string): number {
  const days = new Set(sessions.map((s) => s.date));
  let day = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** Venyttelyminuutit viikoittain (viikon maanantai → minuutit), uusin ensin. */
export function weeklyMinutes(sessions: readonly Session[], weeks: number, today: string): { week: string; minutes: number }[] {
  const out: { week: string; minutes: number }[] = [];
  for (let i = 0; i < weeks; i++) {
    const week = addDays(weekStart(today), -7 * i);
    const end = addDays(week, 7);
    const sec = sessions.filter((s) => s.date >= week && s.date < end).reduce((n, s) => n + s.durationSec, 0);
    out.push({ week, minutes: Math.round(sec / 60) });
  }
  return out;
}

/** Tämän viikon tilanne tavoitteeseen nähden. */
export function goalProgress(sessions: readonly Session[], goal: StretchGoal, today: string) {
  const week = weekStart(today);
  const thisWeek = sessions.filter((s) => s.date >= week && s.date <= today);
  const pelvis = thisWeek.filter((s) => s.routineType === "lantion-asento").length;
  const workdaysSoFar = Math.min(5, isoWeekday(today));
  const breakDays = new Set(thisWeek.filter((s) => s.routineType === "taukojumppa" && isoWeekday(s.date) <= 5).map((s) => s.date)).size;
  return {
    pelvis,
    pelvisGoal: goal.pelvisPerWeek,
    breakDays,
    breakDaysGoal: goal.breaksOnWorkdays ? workdaysSoFar : 0,
  };
}

/** Tänään tehdyt taukojumpat. */
export function breaksToday(sessions: readonly Session[], today: string): number {
  return sessions.filter((s) => s.date === today && s.routineType === "taukojumppa").length;
}
