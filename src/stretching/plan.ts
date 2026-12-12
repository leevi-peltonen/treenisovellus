/** Rutiinin kokoaminen tallennetuilla asetuksilla: välineet, liikkuvuustestin painotukset ja päivän siemen. */
import { todayIso } from "../training/dates";
import type { MuscleGroup } from "../data/exercises";
import { generateRoutine, seedFrom, type Routine, type RoutineType } from "./generator";
import { getStretchGear } from "./repo";
import { latestWeights } from "./mobility";

/** Kokoaa päivän rutiinin. Sama päivä ja tyyppi tuottavat saman listan, toinen päivä eri. */
export async function planRoutine(type: RoutineType, minutes: number, muscleGroups?: MuscleGroup[]): Promise<Routine> {
  const [equipment, weights] = await Promise.all([getStretchGear(), latestWeights()]);
  return generateRoutine({ type, minutes, equipment, muscleGroups, weights, seed: seedFrom(`${todayIso()}:${type}:${minutes}`) });
}
