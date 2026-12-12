import { equipmentOf, type ExerciseInfo, type MuscleGroup } from "./exercises";

/** Liikelistan haku ja suodattimet; `null` tarkoittaa, ettei suodatinta ole valittu. */
export interface ExerciseFilter {
  query: string;
  muscleGroup: MuscleGroup | null;
  /** Väline sellaisena kuin se on liikkeen `equipment`-kentässä, esim. "Käsipainot". */
  equipment: string | null;
}

/** Suodatin, joka näyttää kaikki liikkeet. */
export const EMPTY_FILTER: ExerciseFilter = { query: "", muscleGroup: null, equipment: null };

/** Onko hakua tai yhtään suodatinta käytössä. */
export function isFilterActive(filter: ExerciseFilter): boolean {
  return filter.query.trim() !== "" || filter.muscleGroup !== null || filter.equipment !== null;
}

/**
 * Välineet, joilla liikkeitä voi suodattaa, siinä järjestyksessä kuin ne esiintyvät
 * liikepankissa. Lista johdetaan liikkeistä, jotta jokainen vaihtoehto löytää jotain.
 */
export function equipmentOptions(exercises: readonly ExerciseInfo[]): string[] {
  return [...new Set(exercises.flatMap(equipmentOf))];
}

/**
 * Palauttaa liikkeet, jotka täyttävät kaikki suodattimen ehdot. Tekstihaku katsoo
 * nimen lisäksi lihakset ja välineet, koska käyttäjä hakee usein niillä.
 */
export function filterExercises(exercises: readonly ExerciseInfo[], filter: ExerciseFilter): ExerciseInfo[] {
  const q = filter.query.trim().toLowerCase();
  return exercises.filter(
    (e) =>
      (!filter.muscleGroup || e.muscleGroup === filter.muscleGroup) &&
      (!filter.equipment || equipmentOf(e).includes(filter.equipment)) &&
      (!q || e.name.toLowerCase().includes(q) || e.muscles.toLowerCase().includes(q) || e.equipment.toLowerCase().includes(q)),
  );
}
