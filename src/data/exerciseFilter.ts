import type { ExerciseInfo, MuscleGroup } from "./exercises";

/** Liikelistan haku ja suodattimet; `null` tarkoittaa, ettei suodatinta ole valittu. */
export interface ExerciseFilter {
  query: string;
  muscleGroup: MuscleGroup | null;
}

/** Suodatin, joka näyttää kaikki liikkeet. */
export const EMPTY_FILTER: ExerciseFilter = { query: "", muscleGroup: null };

/**
 * Palauttaa liikkeet, jotka täyttävät kaikki suodattimen ehdot. Tekstihaku katsoo
 * nimen lisäksi lihakset ja välineet, koska käyttäjä hakee usein niillä.
 */
export function filterExercises(exercises: readonly ExerciseInfo[], filter: ExerciseFilter): ExerciseInfo[] {
  const q = filter.query.trim().toLowerCase();
  return exercises.filter(
    (e) =>
      (!filter.muscleGroup || e.muscleGroup === filter.muscleGroup) &&
      (!q || e.name.toLowerCase().includes(q) || e.muscles.toLowerCase().includes(q) || e.equipment.toLowerCase().includes(q)),
  );
}
