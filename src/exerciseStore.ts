import { getDb } from "./db";
import { EXERCISES, type MuscleGroup } from "./data/exercises";
import { customExercises, customSlug, setCustomExercises, type CustomExercise, type CustomLoad, type CustomUnit } from "./data/customExercises";

let synced: Promise<void> | null = null;

/**
 * Kirjoittaa liikepankin tietokantaan (lisää uudet, päivittää muuttuneet) ja lataa omat
 * liikkeet muistiin. Ajetaan kerran sovelluksen käynnistyessä.
 */
export function syncExercises(): Promise<void> {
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
    await loadCustomExercises();
  })();
  return synced;
}

// --- Omat liikkeet (#11) --------------------------------------------------------------

type CustomRow = {
  id: number;
  slug: string;
  name: string;
  muscle_group: string;
  equipment: string | null;
  muscles: string | null;
  instructions: string | null;
  tips: string | null;
  load_type: string | null;
  unit: string | null;
};

const lines = (s: string | null) => (s ?? "").split("\n").map((x) => x.trim()).filter(Boolean);

/** Lataa omat liikkeet tietokannasta muistiin ja palauttaa ne nimen mukaan järjestettynä. */
export async function loadCustomExercises(): Promise<CustomExercise[]> {
  const db = await getDb();
  const rows = await db.select<CustomRow[]>(
    `SELECT id, slug, name, muscle_group, equipment, muscles, instructions, tips, load_type, unit
       FROM exercises WHERE is_custom = 1 ORDER BY name`,
  );
  const list = rows.map(
    (r): CustomExercise => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      muscleGroup: r.muscle_group as MuscleGroup,
      muscles: r.muscles ?? "",
      equipment: r.equipment || "Kehonpaino",
      steps: lines(r.instructions),
      tips: lines(r.tips),
      animation: "",
      load: (r.load_type as CustomLoad) ?? "kehonpaino",
      unit: (r.unit as CustomUnit) ?? "toistot",
    }),
  );
  setCustomExercises(list);
  return list;
}

export interface CustomExerciseInput {
  name: string;
  muscleGroup: MuscleGroup;
  muscles: string;
  equipment: string[];
  steps: string[];
  tips: string[];
  load: CustomLoad;
  unit: CustomUnit;
}

/** Lisää uuden oman liikkeen tai päivittää olemassa olevan (id annettu). Slug ei muutu muokatessa. */
export async function saveCustomExercise(input: CustomExerciseInput, id?: number): Promise<string> {
  const db = await getDb();
  const name = input.name.trim();
  if (!name) throw new Error("Anna liikkeelle nimi.");
  const [clash] = await db.select<{ id: number }[]>("SELECT id FROM exercises WHERE lower(name) = lower($1) AND id != $2", [name, id ?? -1]);
  if (clash) throw new Error(`Liike nimeltä "${name}" on jo olemassa.`);
  const values = [
    name,
    input.muscleGroup,
    input.equipment.length ? input.equipment.join(", ") : "Kehonpaino",
    input.muscles.trim(),
    input.steps.join("\n"),
    input.tips.join("\n"),
    input.load,
    input.unit,
  ];
  let slug: string;
  if (id !== undefined) {
    await db.execute(
      `UPDATE exercises SET name = $1, muscle_group = $2, equipment = $3, muscles = $4, instructions = $5, tips = $6, load_type = $7, unit = $8
        WHERE id = $9 AND is_custom = 1`,
      [...values, id],
    );
    slug = customExercises().find((e) => e.id === id)?.slug ?? "";
  } else {
    const taken = new Set((await db.select<{ slug: string }[]>("SELECT slug FROM exercises WHERE slug IS NOT NULL")).map((r) => r.slug));
    slug = customSlug(name, (s) => taken.has(s));
    await db.execute(
      `INSERT INTO exercises (name, muscle_group, equipment, muscles, instructions, tips, load_type, unit, slug, is_custom, animation_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 1, NULL)`,
      [...values, slug],
    );
  }
  await loadCustomExercises();
  return slug;
}

/**
 * Poistaa oman liikkeen. Jos liike on ohjelmassa tai sillä on kirjattuja sarjoja, sitä ei
 * poisteta, jotta treenihistoria säilyy.
 */
export async function deleteCustomExercise(id: number): Promise<void> {
  const db = await getDb();
  const [used] = await db.select<{ n: number }[]>(
    `SELECT (SELECT COUNT(*) FROM workout_sets WHERE exercise_id = $1) + (SELECT COUNT(*) FROM program_exercises WHERE exercise_id = $1) AS n`,
    [id],
  );
  if (used?.n) throw new Error("Liikettä on käytetty ohjelmassa tai treeneissä, joten sitä ei poisteta. Treenihistoria säilyy.");
  await db.execute("DELETE FROM exercises WHERE id = $1 AND is_custom = 1", [id]);
  await loadCustomExercises();
}
