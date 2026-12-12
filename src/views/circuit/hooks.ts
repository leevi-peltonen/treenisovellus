import { useCallback, useEffect, useState } from "react";
import { CIRCUIT_CHANGED, listCircuitSessions, type CircuitSession } from "../../circuit/repo";
import { suggestCircuit, type CircuitSuggestion } from "../../circuit/suggest";
import type { Program, WorkoutSummary } from "../../training/repo";

/** Kuntopiirit; päivittyy itse, kun piiri kirjataan tai poistetaan missä tahansa näkymässä. */
export function useCircuitSessions(): { sessions: CircuitSession[]; error: string | null } {
  const [sessions, setSessions] = useState<CircuitSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    listCircuitSessions()
      .then((s) => {
        setSessions(s);
        setError(null);
      })
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);
  useEffect(() => {
    reload();
    window.addEventListener(CIRCUIT_CHANGED, reload);
    return () => window.removeEventListener(CIRCUIT_CHANGED, reload);
  }, [reload]);
  return { sessions, error };
}

/** Piiriehdotus tälle päivälle (#90), tai null. */
export function circuitSuggestionFor(program: Program | null, workouts: WorkoutSummary[], circuits: CircuitSession[], today: string): CircuitSuggestion | null {
  if (!program) return null;
  return suggestCircuit({ today, weekdays: program.weekdays, startDate: program.startDate, workoutDates: workouts.map((w) => w.date), circuitDates: circuits.map((c) => c.date) });
}
