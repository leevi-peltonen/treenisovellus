/** Käynnissä oleva treeni. Tallentuu localStorageen, joten se säilyy vaikka sovellus suljetaan. */
import { exerciseHistory, getInventory, type ProgramDay } from "./repo";
import { suggest, type Advice, type LoggedSet } from "./progression";

export interface DraftSet {
  reps: number | null;
  weightKg: number | null;
  done: boolean;
}

export interface DraftExercise {
  slug: string;
  repsMin: number;
  repsMax: number;
  restSec: number;
  advice: Advice;
  note: string;
  previous: LoggedSet[] | null;
  rows: DraftSet[];
}

export interface WorkoutDraft {
  programId: number | null;
  dayId: number | null;
  dayName: string;
  startedAt: number;
  notes: string;
  exercises: DraftExercise[];
}

const KEY = "treeni.activeWorkout";

export function loadDraft(): WorkoutDraft | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as WorkoutDraft) : null;
  } catch {
    return null;
  }
}

export function saveDraft(d: WorkoutDraft | null) {
  if (d) localStorage.setItem(KEY, JSON.stringify(d));
  else localStorage.removeItem(KEY);
}

export interface PlannedExercise {
  slug: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSec: number;
  weightKg: number | null;
}

export interface PlanItem extends PlannedExercise {
  advice: Advice;
  note: string;
  suggested: LoggedSet[];
  previous: LoggedSet[] | null;
}

/** Ohjelman päivän liikkeet ehdotetuilla painoilla ja toistoilla historian perusteella. */
export async function planDay(day: ProgramDay): Promise<PlanItem[]> {
  const [history, inventory] = await Promise.all([exerciseHistory(day.exercises.map((e) => e.slug)), getInventory()]);
  return day.exercises.map((e) => {
    const h = history.get(e.slug) ?? [];
    const s = suggest(e.slug, { sets: e.sets, repsMin: e.repsMin, repsMax: e.repsMax, weightKg: e.weightKg }, h, { inventory });
    return {
      slug: e.slug,
      sets: e.sets,
      repsMin: e.repsMin,
      repsMax: e.repsMax,
      restSec: e.restSec,
      weightKg: e.weightKg,
      advice: s.advice,
      note: s.note,
      suggested: s.sets,
      previous: h[0] ?? null,
    };
  });
}

export async function buildDraft(programId: number | null, day: ProgramDay): Promise<WorkoutDraft> {
  const plan = await planDay(day);
  return {
    programId,
    dayId: day.id,
    dayName: day.name,
    startedAt: Date.now(),
    notes: "",
    exercises: plan.map((p) => ({
      slug: p.slug,
      repsMin: p.repsMin,
      repsMax: p.repsMax,
      restSec: p.restSec,
      advice: p.advice,
      note: p.note,
      previous: p.previous,
      rows: p.suggested.map((s) => ({ reps: s.reps, weightKg: s.weightKg, done: false })),
    })),
  };
}
