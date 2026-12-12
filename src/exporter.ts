/**
 * Tietojen vienti (#92): treenit, kuntopiirit, ateriat, paino, venyttelyt ja liikkuvuustestit CSV-tiedostoina
 * (Excelin suomenkielinen muoto: puolipiste ja desimaalipilkku) sekä kaikki yhtenä JSON-tiedostona.
 * Vienti vain lukee tietokantaa.
 */
import { invoke } from "@tauri-apps/api/core";
import { getDb, isTauri } from "./db";
import { todayIso } from "./training/dates";
import { exerciseBySlug } from "./training/meta";
import { SLOT_LABELS, type Slot } from "./diet/calc";
import { listWeights } from "./diet/repo";
import { listStretchSessions } from "./stretching/repo";
import { ROUTINE_INFO } from "./stretching/generator";
import { listMobilityResults, MOBILITY_TESTS } from "./stretching/mobility";
import { STRETCHES } from "./data/stretches";
import { listCircuitSessions } from "./circuit/repo";
import { LEVEL_INFO, type Level } from "./training/generator";

export interface ExportFile {
  name: string;
  content: string;
}

type Cell = string | number | null | undefined;

/** Kenttä CSV:hen: luvut desimaalipilkulla, tekstit lainausmerkeissä tarvittaessa. */
export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 100) / 100).replace(".", ",") : "";
  return /[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** CSV Excelille: BOM, jotta ääkköset näkyvät oikein, puolipiste-erotin ja Windowsin rivinvaihdot. */
export function toCsv(headers: string[], rows: Cell[][]): string {
  return "﻿" + [headers, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n") + "\r\n";
}

export interface ExportData {
  sets: { date: string; time: string; workout: string | null; slug: string; setNumber: number; reps: number; weightKg: number | null }[];
  meals: { date: string; slot: string | null; name: string; grams: number | null; kcal: number; protein: number; carbs: number; fat: number }[];
  weights: { date: string; kg: number }[];
  stretches: { date: string; time: string; routine: string; durationSec: number; stretches: string[] }[];
  mobility: { date: string; answers: Record<string, string> }[];
  circuits?: { date: string; time: string; level: string; rounds: number; roundsDone: number; durationSec: number; exercises: string[] }[];
}

/** Kerää kaiken vietävän tietokannasta. */
export async function collectExport(): Promise<ExportData> {
  const db = await getDb();
  const [sets, meals, weights, stretches, mobility, circuits] = await Promise.all([
    db.select<{ performed_at: string; day_name: string | null; slug: string; set_number: number; reps: number; weight_kg: number | null }[]>(
      `SELECT w.performed_at, w.day_name, e.slug, ws.set_number, ws.reps, ws.weight_kg
         FROM workout_sets ws JOIN workouts w ON w.id = ws.workout_id JOIN exercises e ON e.id = ws.exercise_id
        ORDER BY w.performed_at, ws.id`,
    ),
    db.select<{ eaten_on: string; slot: string | null; name: string; grams: number | null; kcal: number; protein_g: number; carbs_g: number; fat_g: number }[]>(
      "SELECT eaten_on, slot, name, grams, kcal, protein_g, carbs_g, fat_g FROM meals ORDER BY eaten_on, id",
    ),
    listWeights(),
    listStretchSessions(),
    listMobilityResults(),
    listCircuitSessions(),
  ]);
  return {
    sets: sets.map((r) => ({
      date: r.performed_at.slice(0, 10),
      time: r.performed_at.slice(11, 16),
      workout: r.day_name,
      slug: r.slug,
      setNumber: r.set_number,
      reps: r.reps,
      weightKg: r.weight_kg,
    })),
    meals: meals.map((r) => ({ date: r.eaten_on, slot: r.slot, name: r.name, grams: r.grams, kcal: r.kcal, protein: r.protein_g, carbs: r.carbs_g, fat: r.fat_g })),
    weights: [...weights].sort((a, b) => a.date.localeCompare(b.date)),
    stretches: [...stretches]
      .sort((a, b) => a.performedAt.localeCompare(b.performedAt))
      .map((s) => ({ date: s.date, time: s.performedAt.slice(11, 16), routine: s.routineType, durationSec: s.durationSec, stretches: s.stretches })),
    mobility: [...mobility].sort((a, b) => a.date.localeCompare(b.date)).map((m) => ({ date: m.date, answers: m.answers })),
    circuits: [...circuits]
      .sort((a, b) => a.performedAt.localeCompare(b.performedAt))
      .map((c) => ({
        date: c.date,
        time: c.performedAt.slice(11, 16),
        level: c.level,
        rounds: c.rounds,
        roundsDone: c.roundsDone,
        durationSec: c.durationSec,
        exercises: c.exercises,
      })),
  };
}

const exerciseName = (slug: string) => exerciseBySlug(slug)?.name ?? slug;
const stretchName = (slug: string) => STRETCHES.find((s) => s.slug === slug)?.name ?? slug;
const routineName = (t: string) => (t in ROUTINE_INFO ? ROUTINE_INFO[t as keyof typeof ROUTINE_INFO].label : t === "yksittainen" ? "Yksittäinen venytys" : t);

/** Muodostaa vietävät tiedostot. Puhdas funktio, jotta muodon voi testata. */
export function buildExportFiles(d: ExportData, exportedAt = todayIso()): ExportFile[] {
  return [
    {
      name: "treenit.csv",
      content: toCsv(
        ["Päivä", "Kello", "Treeni", "Liike", "Sarja", "Toistot tai sekunnit", "Paino (kg)"],
        d.sets.map((s) => [s.date, s.time, s.workout, exerciseName(s.slug), s.setNumber, s.reps, s.weightKg]),
      ),
    },
    {
      name: "ateriat.csv",
      content: toCsv(
        ["Päivä", "Ateria", "Ruoka", "Määrä (g)", "Energia (kcal)", "Proteiini (g)", "Hiilihydraatit (g)", "Rasva (g)"],
        d.meals.map((m) => [m.date, m.slot && m.slot in SLOT_LABELS ? SLOT_LABELS[m.slot as Slot] : m.slot, m.name, m.grams, m.kcal, m.protein, m.carbs, m.fat]),
      ),
    },
    {
      name: "kuntopiirit.csv",
      content: toCsv(
        ["Päivä", "Kello", "Taso", "Kierrokset", "Suunnitellut kierrokset", "Kesto (min)", "Liikkeet"],
        (d.circuits ?? []).map((c) => [c.date, c.time, LEVEL_INFO[c.level as Level]?.label ?? c.level, c.roundsDone, c.rounds, c.durationSec / 60, c.exercises.map(exerciseName).join(", ")]),
      ),
    },
    { name: "paino.csv", content: toCsv(["Päivä", "Paino (kg)"], d.weights.map((w) => [w.date, w.kg])) },
    {
      name: "venyttelyt.csv",
      content: toCsv(
        ["Päivä", "Kello", "Rutiini", "Kesto (min)", "Venytykset"],
        d.stretches.map((s) => [s.date, s.time, routineName(s.routine), s.durationSec / 60, s.stretches.map(stretchName).join(", ")]),
      ),
    },
    {
      name: "liikkuvuustestit.csv",
      content: toCsv(
        ["Päivä", "Testi", "Tulos"],
        d.mobility.flatMap((m) =>
          Object.entries(m.answers).map(([test, answer]) => {
            const t = MOBILITY_TESTS.find((x) => x.id === test);
            return [m.date, t?.name ?? test, t?.options.find((o) => o.id === answer)?.label ?? answer];
          }),
        ),
      ),
    },
    { name: "kaikki.json", content: JSON.stringify({ sovellus: "Treenisovellus", vietyPaivana: exportedAt, ...d }, null, 2) },
  ];
}

/**
 * Vie tiedot. Sovelluksessa käyttäjä valitsee kansion, jonka alle tulee kansio
 * `treenisovellus-vienti-PÄIVÄ`. Selaimessa tiedostot ladataan yksitellen.
 * Palauttaa kansion polun tai null, jos käyttäjä perui.
 */
export async function exportAll(): Promise<{ path: string | null; files: number }> {
  const files = buildExportFiles(await collectExport());
  if (!isTauri()) {
    for (const f of files) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([f.content], { type: f.name.endsWith(".json") ? "application/json" : "text/csv" }));
      a.download = f.name;
      a.click();
      URL.revokeObjectURL(a.href);
    }
    return { path: "selaimen latauskansio", files: files.length };
  }
  const { open } = await import("@tauri-apps/plugin-dialog");
  const dir = await open({ directory: true, title: "Valitse kansio, johon tiedot viedään" });
  if (typeof dir !== "string") return { path: null, files: 0 };
  const path = await invoke<string>("write_export", { dir, folder: `treenisovellus-vienti-${todayIso()}`, files });
  return { path, files: files.length };
}
