/**
 * Treenikalenteri: mikä ohjelman päivä tehdään minäkin päivänä.
 * Päivät kiertävät järjestyksessä treenipäivinä. Rotaatio jatkuu viimeksi tehdystä treenistä,
 * joten väliin jäänyt treeni siirtyy seuraavalle treenipäivälle eikä jää tekemättä.
 */
import { addDays, isoWeekday } from "./dates";

export interface DoneWorkout {
  id: number;
  date: string; // YYYY-MM-DD
  /** Ohjelman päivän indeksi aktiivisessa ohjelmassa, tai null (muu treeni). */
  dayIndex: number | null;
}

export interface ScheduleInput {
  weekdays: number[];
  dayCount: number;
  /** Ohjelman alkupäivä: sitä ennen ei merkitä väliin jääneitä. */
  startDate: string;
  workouts: DoneWorkout[];
  today: string;
}

export interface CalendarDay {
  date: string;
  /** Suunniteltu ohjelman päivä (vain tänään ja tulevaisuudessa). */
  planned: number | null;
  done: DoneWorkout[];
  /** Treenipäivä menneisyydessä ilman treeniä. */
  missed: boolean;
  isTraining: boolean;
}

/** Seuraavaksi tehtävän ohjelman päivän indeksi. */
export function nextDayIndex(input: Pick<ScheduleInput, "dayCount" | "workouts">): number {
  if (input.dayCount === 0) return 0;
  const last = [...input.workouts]
    .filter((w) => w.dayIndex !== null && w.dayIndex < input.dayCount)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .pop();
  return last ? (last.dayIndex! + 1) % input.dayCount : 0;
}

/** Kalenteri päivämäärille from..to (molemmat mukaan lukien). */
export function buildCalendar(input: ScheduleInput, from: string, to: string): CalendarDay[] {
  const byDate = new Map<string, DoneWorkout[]>();
  for (const w of input.workouts) byDate.set(w.date, [...(byDate.get(w.date) ?? []), w]);
  const isTraining = (d: string) => input.weekdays.includes(isoWeekday(d));

  // Tulevien päivien suunnitelma alkaa tänään, ellei tänään ole jo treenattu.
  const planned = new Map<string, number>();
  if (input.dayCount > 0 && input.weekdays.length > 0) {
    let next = nextDayIndex(input);
    let cursor = byDate.has(input.today) ? addDays(input.today, 1) : input.today;
    while (cursor <= to) {
      if (isTraining(cursor)) {
        planned.set(cursor, next);
        next = (next + 1) % input.dayCount;
      }
      cursor = addDays(cursor, 1);
    }
  }

  const out: CalendarDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const done = byDate.get(d) ?? [];
    out.push({
      date: d,
      planned: planned.get(d) ?? null,
      done,
      missed: d < input.today && d >= input.startDate && isTraining(d) && done.length === 0,
      isTraining: isTraining(d),
    });
  }
  return out;
}

/** Seuraava suunniteltu treeni tänään tai myöhemmin. */
export function nextPlanned(input: ScheduleInput): { date: string; dayIndex: number } | null {
  const days = buildCalendar(input, input.today, addDays(input.today, 14));
  const hit = days.find((d) => d.planned !== null);
  return hit ? { date: hit.date, dayIndex: hit.planned! } : null;
}

/** Rakentaa kalenterin syötteen ohjelmasta ja kirjatuista treeneistä. */
export function scheduleInputFor(
  program: { id: number; weekdays: number[]; startDate: string; days: { id: number }[] },
  workouts: { id: number; date: string; programId: number | null; dayId: number | null }[],
  today: string,
): ScheduleInput {
  return {
    weekdays: program.weekdays,
    dayCount: program.days.length,
    startDate: program.startDate,
    today,
    workouts: workouts.map((w) => {
      const idx = w.programId === program.id ? program.days.findIndex((d) => d.id === w.dayId) : -1;
      return { id: w.id, date: w.date, dayIndex: idx >= 0 ? idx : null };
    }),
  };
}
