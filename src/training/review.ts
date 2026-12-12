/**
 * Viikkokatsaus (#50): edellisen viikon treenit, ennätykset, volyymi sekä ruokavalion
 * kalorit ja painon kehitys yhteen korttiin.
 */
import { addDays, isoWeekday } from "./dates";
import { findNewRecords, setVolume, type NewRecord, type SetRow } from "./stats";

export interface WeeklyReview {
  /** Viikon maanantai. */
  week: string;
  planned: number;
  done: number;
  records: NewRecord[];
  volume: number;
  prevVolume: number;
  /** Volyymin muutos edelliseen viikkoon (0,1 = +10 %), null jos edellinen viikko oli tyhjä. */
  volumeChange: number | null;
  kcalAvg: number | null;
  kcalDays: number;
  weightAvg: number | null;
  /** Viikon keskipainon muutos edellisestä viikosta, kg. */
  weightChange: number | null;
}

export interface ReviewInput {
  week: string;
  rows: SetRow[];
  /** Kirjattujen treenien päivät. */
  workoutDates: string[];
  /** Ohjelman treenipäivät (ISO 1–7) ja alkupäivä, tai null jos ohjelmaa ei ole. */
  program: { weekdays: number[]; startDate: string } | null;
  /** Päivän kalorit (vain päivät, joille on kirjattu jotain). */
  kcal: Map<string, number>;
  weights: { date: string; kg: number }[];
}

const inWeek = (date: string, week: string) => date >= week && date < addDays(week, 7);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Kokoaa viikon katsauksen. Ruokavaliotiedot ovat null, jos niitä ei ole kirjattu. */
export function buildReview(i: ReviewInput): WeeklyReview {
  const prevWeek = addDays(i.week, -7);
  const days = Array.from({ length: 7 }, (_, k) => addDays(i.week, k));
  const planned = i.program ? days.filter((d) => d >= i.program!.startDate && i.program!.weekdays.includes(isoWeekday(d))).length : 0;
  const done = new Set(i.workoutDates.filter((d) => inWeek(d, i.week))).size;

  const before = i.rows.filter((r) => r.date < i.week);
  const current = i.rows.filter((r) => inWeek(r.date, i.week));
  const volume = current.reduce((s, r) => s + setVolume(r), 0);
  const prevVolume = i.rows.filter((r) => inWeek(r.date, prevWeek)).reduce((s, r) => s + setVolume(r), 0);

  const kcalDays = days.filter((d) => (i.kcal.get(d) ?? 0) > 0);
  const w = avg(i.weights.filter((x) => inWeek(x.date, i.week)).map((x) => x.kg));
  const wPrev = avg(i.weights.filter((x) => inWeek(x.date, prevWeek)).map((x) => x.kg));

  return {
    week: i.week,
    planned,
    done,
    records: findNewRecords(before, current),
    volume,
    prevVolume,
    volumeChange: prevVolume > 0 ? volume / prevVolume - 1 : null,
    kcalAvg: avg(kcalDays.map((d) => i.kcal.get(d)!)),
    kcalDays: kcalDays.length,
    weightAvg: w,
    weightChange: w !== null && wPrev !== null ? w - wPrev : null,
  };
}

/** Onko viikossa mitään näytettävää. */
export const reviewHasContent = (r: WeeklyReview) => r.planned > 0 || r.done > 0 || r.kcalDays > 0 || r.weightAvg !== null;
