import { MUSCLE_GROUPS, type ExerciseInfo, type MuscleGroup } from "./exercises";

/** Yhden lihasryhmän liikkeet listassa. */
export interface ExerciseGroup {
  muscleGroup: MuscleGroup;
  exercises: ExerciseInfo[];
}

/**
 * Ryhmittelee liikkeet lihasryhmittäin `MUSCLE_GROUPS`-järjestyksessä.
 * Tyhjät ryhmät jätetään pois, jotta haku ei jätä listaan orpoja otsikoita;
 * ryhmän sisällä liikkeet pysyvät annetussa järjestyksessä.
 */
export function groupByMuscle(exercises: readonly ExerciseInfo[]): ExerciseGroup[] {
  return MUSCLE_GROUPS.map((muscleGroup) => ({
    muscleGroup,
    exercises: exercises.filter((e) => e.muscleGroup === muscleGroup),
  })).filter((g) => g.exercises.length > 0);
}
