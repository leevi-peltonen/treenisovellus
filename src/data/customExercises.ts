/**
 * Omat liikkeet (#11). Ne tallentuvat tietokantaan, ja tämä rekisteri pitää ne muistissa,
 * jotta nimet, tiedot ja kuormatyyppi löytyvät samalla tavalla kuin liikepankin liikkeille.
 */
import type { ExerciseInfo } from "./exercises";

export type CustomLoad = "kehonpaino" | "kasipaino" | "kahvakuula" | "levytanko";
export type CustomUnit = "toistot" | "sekunnit";

export interface CustomExercise extends ExerciseInfo {
  id: number;
  load: CustomLoad;
  unit: CustomUnit;
}

let custom: CustomExercise[] = [];

export const customExercises = (): readonly CustomExercise[] => custom;
export const customBySlug = (slug: string) => custom.find((e) => e.slug === slug);
export function setCustomExercises(list: CustomExercise[]) {
  custom = list;
}

/** Pysyvä slug omalle liikkeelle nimen perusteella, esim. "Nilkkapainot sivulle" -> "oma-nilkkapainot-sivulle". */
export function customSlug(name: string, taken: (slug: string) => boolean): string {
  const base =
    "oma-" +
    (name
      .toLowerCase()
      .replace(/ä/g, "a")
      .replace(/ö/g, "o")
      .replace(/å/g, "a")
      .normalize("NFD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "liike");
  let slug = base;
  for (let i = 2; taken(slug); i++) slug = `${base}-${i}`;
  return slug;
}
