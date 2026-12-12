/**
 * Päivän treenin säädöt, jotka eivät muuta ohjelmaa: tauon jälkeinen paluu (#38),
 * kevennysviikko (#39), lämmittelysarjat ja käsipainojen säätö (#40) sekä aikabudjetti (#42).
 * Kaikki funktiot ovat puhtaita, jotta niitä voi testata ilman tietokantaa.
 */
import { addDays, daysBetween } from "./dates";
import { availableWeights, nextWeightDown, platesPerSide, type Inventory } from "./inventory";
import { metaFor, roundWeight } from "./meta";
import type { LoggedSet } from "./progression";
import { fmtNum } from "./format";

// --- Tauon jälkeinen paluu (#38) ------------------------------------------------------

/** Tauko, kun edellisestä treenistä on yli näin monta päivää. */
export const BREAK_DAYS = 10;

export interface BreakInfo {
  /** Tauon pituus päivinä. */
  daysOff: number;
  /** Montako treenipäivää tauon jälkeen on jo tehty (0 = tänään on ensimmäinen). */
  sessionsSince: number;
  /** Viimeinen treenipäivä ennen taukoa. */
  lastBefore: string;
  /** Painojen kevennys prosentteina ensimmäisessä treenissä tauon jälkeen. */
  pct: number;
}

/** Kevennys tauon pituuden mukaan: 11–14 pv 10 %, 15–27 pv 15 %, 4 viikkoa tai yli 20 %. */
export function breakPct(daysOff: number): number {
  if (daysOff <= BREAK_DAYS) return 0;
  if (daysOff < 15) return 10;
  if (daysOff < 28) return 15;
  return 20;
}

/**
 * Onko treeneissä ollut pitkä tauko, jonka jälkeen painot palaavat vielä takaisin.
 * Paluu kestää kolme treeniä: kevennetty, puoliväli ja tauon edeltävä taso.
 */
export function breakStatus(workoutDates: string[], today: string): BreakInfo | null {
  const dates = [...new Set(workoutDates.map((d) => d.slice(0, 10)))].filter((d) => d <= today).sort().reverse();
  if (dates.length === 0) return null;
  const points = [today, ...dates];
  // Tänään (0) tai jo tehdyt 1–2 treeniä tauon jälkeen.
  for (let k = 0; k <= 2 && k + 1 < points.length; k++) {
    const after = points[k];
    const before = points[k + 1];
    const gap = daysBetween(before, after);
    if (gap > BREAK_DAYS) return { daysOff: gap, sessionsSince: k, lastBefore: before, pct: breakPct(gap) };
  }
  return null;
}

// --- Kevennysviikko (#39) -------------------------------------------------------------

export interface DeloadStatus {
  active: boolean;
  reason: "jakso" | "jumitus" | null;
  from: string;
  to: string;
}

/** Kevennysviikolla sarjoja on noin 40 % vähemmän ja paino noin 10 % kevyempi. */
export const DELOAD_SET_FACTOR = 0.6;
export const DELOAD_WEIGHT_FACTOR = 0.9;
/** Näin monta jumittunutta liikettä saa sovelluksen ehdottamaan kevennysviikkoa etuajassa. */
export const STALL_LIMIT = 3;

/** Jakson viimeinen viikko on kevennysviikko; käsin aloitettu kevennys kestää 7 päivää. */
export function deloadWeek(program: { startDate: string; blockWeeks: number }, manualStart: string | null): { from: string; to: string; reason: "jakso" | "jumitus" }[] {
  const weeks: { from: string; to: string; reason: "jakso" | "jumitus" }[] = [];
  if (program.blockWeeks >= 2) {
    const from = addDays(program.startDate, 7 * (program.blockWeeks - 1));
    weeks.push({ from, to: addDays(from, 6), reason: "jakso" });
  }
  if (manualStart) weeks.push({ from: manualStart, to: addDays(manualStart, 6), reason: "jumitus" });
  return weeks;
}

export function deloadStatus(program: { startDate: string; blockWeeks: number }, manualStart: string | null, date: string): DeloadStatus {
  const hit = deloadWeek(program, manualStart).find((w) => date >= w.from && date <= w.to);
  return hit ? { active: true, ...hit } : { active: false, reason: null, from: "", to: "" };
}

/** Kevennysviikon sarjamäärä. */
export const deloadSets = (sets: number) => Math.max(1, Math.round(sets * DELOAD_SET_FACTOR));

/** Kevennysviikon paino: noin 10 % kevyempi omista painoista, tai sama jos kevyempää ei ole. */
export function deloadWeight(slug: string, kg: number, inv?: Inventory | null): number {
  const lighter = roundWeight(slug, kg * DELOAD_WEIGHT_FACTOR, inv);
  if (lighter < kg) return lighter;
  const own = inv ? availableWeights(metaFor(slug).load, inv) : null;
  return (own && nextWeightDown(own, kg)) ?? kg;
}

// --- Lämmittely ja käsipainojen säätö (#40) -----------------------------------------

/** Lämmittelysarjat ~50 % ja ~75 % työpainosta, pyöristettynä omiin painoihin. */
export function warmupSets(slug: string, workKg: number | null, inv?: Inventory | null): LoggedSet[] {
  if (!workKg || metaFor(slug).load === "kehonpaino") return [];
  const out: LoggedSet[] = [];
  for (const [f, reps] of [
    [0.5, 8],
    [0.75, 5],
  ] as const) {
    const kg = roundWeight(slug, workKg * f, inv);
    if (kg > 0 && kg < workKg && !out.some((s) => s.weightKg === kg)) out.push({ reps, weightKg: kg });
  }
  return out;
}

/** Ohje käsipainojen säätöön, esim. "Säädä käsipainot 9,5 kg (levyt per puoli: 2,5 + 1,25)". */
export function dumbbellSetup(slug: string, kg: number | null, inv?: Inventory | null): string | null {
  if (!kg || metaFor(slug).load !== "kasipaino") return null;
  const plates = inv ? platesPerSide(inv.dumbbell, kg) : null;
  const text = `Säädä käsipainot ${fmtNum(kg, 2)} kg`;
  if (!plates) return text;
  return plates.length ? `${text} (levyt per puoli: ${plates.map((p) => fmtNum(p, 2)).join(" + ")})` : `${text} (pelkkä tanko)`;
}

/** Päälikkeet ovat päivän alussa olevat moninivelliikkeet; niiden järjestys pysyy aina. */
export function mainCount(items: { slug: string }[]): number {
  let n = 0;
  while (n < items.length && metaFor(items[n].slug).compound) n++;
  return Math.min(n, Math.max(1, items.length - 1));
}

/**
 * Järjestää apuliikkeiden käsipainoliikkeet painon mukaan (raskain ensin), jotta käsipainoja
 * säädetään harvemmin. Muut liikkeet ja päälikkeet pysyvät paikallaan.
 */
export function orderForDumbbells<T extends { slug: string; weightKg: number | null }>(items: T[]): T[] {
  const first = mainCount(items);
  const slots = items.map((it, i) => (i >= first && metaFor(it.slug).load === "kasipaino" ? i : -1)).filter((i) => i >= 0);
  const sorted = slots.map((i) => items[i]).sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0));
  const out = [...items];
  slots.forEach((slot, k) => (out[slot] = sorted[k]));
  return out;
}

// --- Aikabudjetti (#42) -------------------------------------------------------------

export interface TimedItem {
  slug: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSec: number;
  /** Lämmittelysarjojen määrä. */
  warmups?: number;
}

/** Arvioitu kesto sekunteina: työaika, levot sarjojen välissä ja siirtymät liikkeiden välillä. */
export function estimateSeconds(items: TimedItem[]): number {
  let total = 0;
  items.forEach((it, i) => {
    const timed = metaFor(it.slug).unit === "sekunnit";
    const work = timed ? it.repsMax : ((it.repsMin + it.repsMax) / 2) * 4;
    total += it.sets * work + 60; // 60 s siirtyminen ja välineiden säätö
    total += (it.warmups ?? 0) * (work + 60);
    const isLast = i === items.length - 1;
    total += (isLast ? Math.max(0, it.sets - 1) : it.sets) * it.restSec;
  });
  return Math.round(total);
}

export const estimateMinutes = (items: TimedItem[]) => Math.round(estimateSeconds(items) / 60);

export const BUDGETS = [45, 30, 20] as const;

/**
 * Lyhentää treenin aikaan: ensin apuliikkeiden sarjoja (vähintään 2 jää), sitten apuliikkeitä
 * lopusta alkaen. Päälikkeet pysyvät aina. Lopun `protectedTail` liikettä (ryhtiosio #87)
 * karsitaan vasta, kun muut apuliikkeet on jo poistettu.
 */
export function fitToBudget<T extends TimedItem>(items: T[], minutes: number | null, protectedTail = 0): { items: T[]; shortened: boolean } {
  if (!minutes) return { items, shortened: false };
  const limit = minutes * 60;
  const mains = mainCount(items);
  let tail = Math.min(protectedTail, Math.max(0, items.length - mains));
  let out = items.map((it) => ({ ...it }));
  let shortened = false;
  const over = () => estimateSeconds(out) > limit;
  const accEnd = () => out.length - tail;

  // 1. Apuliikkeiden sarjat, lopusta alkaen kierros kerrallaan.
  let reduced = true;
  while (over() && reduced) {
    reduced = false;
    for (let i = accEnd() - 1; i >= mains && over(); i--) {
      if (out[i].sets > 2) {
        out[i].sets -= 1;
        reduced = shortened = true;
      }
    }
  }
  // 2. Apuliikkeet kokonaan, viimeisestä alkaen, suojattu loppuosa säilyy.
  while (over() && accEnd() > mains) {
    out.splice(accEnd() - 1, 1);
    shortened = true;
  }
  // 3. Lopuksi suojattu loppuosa.
  while (over() && tail > 0) {
    out = out.slice(0, -1);
    tail--;
    shortened = true;
  }
  return { items: out, shortened };
}

/** Kehon tavoite (#54): apuliikkeiden volyymin muutos. Rasvanpudotuksessa vähemmän, massakaudella enemmän. */
export const GOAL_VOLUME: Record<"pudotus" | "yllapito" | "massa", number> = { pudotus: -0.2, yllapito: 0, massa: 0.2 };
export const BODY_GOAL_LABEL: Record<"pudotus" | "yllapito" | "massa", string> = {
  pudotus: "Rasvanpudotus",
  yllapito: "Ylläpito",
  massa: "Lihasmassa",
};

/**
 * Sarjamäärät kehon tavoitteen mukaan (#54). Päälikkeisiin ei kosketa. Pudotuksessa noin 20 %
 * apuliikkeiden sarjoista lähtee lopusta alkaen (vähintään 1 sarja jää), massakaudella noin 20 %
 * lisää alusta alkaen (enintään +1 per liike).
 */
export function goalSetCounts(sets: number[], mains: number, goal: keyof typeof GOAL_VOLUME | null): number[] {
  const f = goal ? GOAL_VOLUME[goal] : 0;
  const out = [...sets];
  const acc = out.map((_, i) => i).filter((i) => i >= mains);
  let n = Math.round(acc.reduce((a, i) => a + out[i], 0) * Math.abs(f));
  if (f < 0) {
    for (let guard = 0; n > 0 && guard < 50; guard++) {
      const i = [...acc].reverse().find((k) => out[k] > 1 && out[k] >= Math.max(...acc.map((j) => out[j])));
      if (i === undefined) break;
      out[i]--;
      n--;
    }
  } else if (f > 0) {
    for (const i of acc) {
      if (n <= 0) break;
      out[i]++;
      n--;
    }
  }
  return out;
}
