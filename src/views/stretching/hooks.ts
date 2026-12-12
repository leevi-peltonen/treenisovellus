import { useCallback, useEffect, useState } from "react";
import { listStretchSessions, STRETCH_CHANGED, type StretchSession } from "../../stretching/repo";
import type { MuscleGroup } from "../../data/exercises";
import type { Program, WorkoutSummary } from "../../training/repo";
import { muscleGroupsOf } from "../../stretching/today";

/** Venyttelykerrat; päivittyy itse, kun venyttely kirjataan missä tahansa näkymässä. */
export function useStretchSessions(): { sessions: StretchSession[]; error: string | null; reload: () => void } {
  const [sessions, setSessions] = useState<StretchSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    listStretchSessions()
      .then((s) => {
        setSessions(s);
        setError(null);
      })
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);
  useEffect(() => {
    reload();
    window.addEventListener(STRETCH_CHANGED, reload);
    return () => window.removeEventListener(STRETCH_CHANGED, reload);
  }, [reload]);
  return { sessions, error, reload };
}

/** Päivän treenin lihasryhmät: tänään tehdyn treenin päivä, muuten ohjelman seuraava/ensimmäinen päivä. */
export function trainingMuscleGroups(program: Program | null, workouts: WorkoutSummary[], today: string, dayIndex?: number): MuscleGroup[] {
  if (!program) return [];
  const done = workouts.find((w) => w.date === today && w.dayId !== null);
  const day = program.days.find((d) => d.id === done?.dayId) ?? program.days[dayIndex ?? 0];
  return muscleGroupsOf(day?.exercises.map((e) => e.slug) ?? []);
}
