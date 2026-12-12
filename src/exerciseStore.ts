import { getDb, isTauri } from "./db";
import { EXERCISES } from "./data/exercises";

let synced: Promise<void> | null = null;

/**
 * Kirjoittaa liikepankin tietokantaan (lisää uudet, päivittää muuttuneet).
 * Ajetaan kerran sovelluksen käynnistyessä. Selaimessa (ilman Tauria) ei tehdä mitään.
 */
export function syncExercises(): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  synced ??= (async () => {
    const db = await getDb();
    for (const e of EXERCISES) {
      await db.execute(
        `INSERT INTO exercises (slug, name, muscle_group, equipment, muscles, instructions, animation_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT(slug) DO UPDATE SET
           name = excluded.name,
           muscle_group = excluded.muscle_group,
           equipment = excluded.equipment,
           muscles = excluded.muscles,
           instructions = excluded.instructions,
           animation_key = excluded.animation_key`,
        [e.slug, e.name, e.muscleGroup, e.equipment, e.muscles, e.steps.join("\n"), e.animation],
      );
    }
  })();
  return synced;
}
