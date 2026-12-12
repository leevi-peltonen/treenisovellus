/**
 * Välinevarasto (#37): mitä välineitä ja painoja kotona oikeasti on.
 * Painoehdotukset pyöristetään vain painoihin, jotka omilla välineillä saa tehtyä.
 */
import type { Load } from "./meta";

/** Säädettävät käsipainot: joko valitsin (min–max askelin) tai irtolevyt tangolla. */
export type DumbbellSpec =
  | { kind: "valitsin"; min: number; max: number; step: number }
  | { kind: "levyt"; handleKg: number; /** Levyparit yhteen käsipainoon (yksi levy kummallekin puolelle). */ platePairs: number[] };

export interface Inventory {
  /** Käytettävissä olevat välineet (EQUIPMENT-nimet ja "Kuminauha"). */
  items: string[];
  dumbbell: DumbbellSpec;
  /** Kahvakuulat kiinteinä painoina, kg. */
  kettlebells: number[];
  barbell: { min: number; max: number; step: number };
}

/** Leevin kotivälineet: säädettävät käsipainot, 5 kg kahvakuula ja kahvallinen kuminauha. */
export const HOME_INVENTORY: Inventory = {
  items: ["Käsipainot", "Kahvakuula", "Kuminauha"],
  dumbbell: { kind: "valitsin", min: 2, max: 24, step: 2 },
  kettlebells: [5],
  barbell: { min: 20, max: 150, step: 2.5 },
};

export const GYM_INVENTORY: Inventory = {
  items: ["Levytanko", "penkki", "Käsipainot", "Kahvakuula", "Leuanvetotanko", "Dippitanko", "Kuminauha"],
  dumbbell: { kind: "valitsin", min: 2, max: 50, step: 2 },
  kettlebells: [8, 12, 16, 20, 24, 28, 32],
  barbell: { min: 20, max: 250, step: 2.5 },
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Kaikki painot, jotka käsipainoon saa säädettyä, pienimmästä suurimpaan. */
export function dumbbellWeights(d: DumbbellSpec): number[] {
  if (d.kind === "valitsin") {
    const out: number[] = [];
    if (d.step <= 0 || d.max < d.min) return [d.min];
    for (let w = d.min; w <= d.max + 1e-9 && out.length < 500; w += d.step) out.push(r2(w));
    return out;
  }
  const pairs = d.platePairs.filter((p) => p > 0).slice(0, 14);
  const sums = new Set<number>();
  for (let mask = 0; mask < 1 << pairs.length; mask++) {
    let s = 0;
    pairs.forEach((p, i) => {
      if (mask & (1 << i)) s += p;
    });
    sums.add(r2(d.handleKg + 2 * s));
  }
  return [...sums].sort((a, b) => a - b);
}

/** Levyt yhdelle puolelle, joilla käsipaino saadaan haluttuun painoon (isoimmat ensin), tai null. */
export function platesPerSide(d: DumbbellSpec, kg: number): number[] | null {
  if (d.kind !== "levyt") return null;
  const target = r2((kg - d.handleKg) / 2);
  if (target < 0) return null;
  const pairs = [...d.platePairs].filter((p) => p > 0).sort((a, b) => b - a);
  // Pieni haku: levyjä on vähän, joten käydään yhdistelmät läpi ja valitaan vähiten levyjä.
  let best: number[] | null = null;
  for (let mask = 0; mask < 1 << Math.min(pairs.length, 14); mask++) {
    const pick = pairs.filter((_, i) => mask & (1 << i));
    if (Math.abs(r2(pick.reduce((a, b) => a + b, 0)) - target) < 0.01 && (!best || pick.length < best.length)) best = pick;
  }
  return best;
}

/** Saatavilla olevat painot kuormatyypille, tai null jos painoa ei käytetä. */
export function availableWeights(load: Load, inv: Inventory): number[] | null {
  if (load === "kasipaino") return dumbbellWeights(inv.dumbbell);
  if (load === "kahvakuula") return inv.kettlebells.length ? [...inv.kettlebells].sort((a, b) => a - b) : null;
  if (load === "levytanko") {
    const { min, max, step } = inv.barbell;
    return dumbbellWeights({ kind: "valitsin", min, max, step });
  }
  return null;
}

/** Lähin saatavilla oleva paino (tasatilanteessa kevyempi). */
export function nearestWeight(weights: number[], kg: number): number {
  let best = weights[0];
  for (const w of weights) if (Math.abs(w - kg) < Math.abs(best - kg) - 1e-9) best = w;
  return best;
}

/** Seuraava saatavilla oleva paino ylöspäin, tai null jos ollaan jo suurimmassa. */
export function nextWeightUp(weights: number[], kg: number): number | null {
  return weights.find((w) => w > kg + 1e-9) ?? null;
}

/** Seuraava saatavilla oleva paino alaspäin, tai null jos ollaan jo pienimmässä. */
export function nextWeightDown(weights: number[], kg: number): number | null {
  return [...weights].reverse().find((w) => w < kg - 1e-9) ?? null;
}

/** Tarkistaa tallennetun varaston rakenteen; puuttuvat osat täydennetään kotioletuksista. */
export function parseInventory(raw: string | null): Inventory | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Inventory>;
    const nums = (a: unknown) => (Array.isArray(a) ? a.map(Number).filter((n) => Number.isFinite(n) && n > 0) : []);
    let dumbbell = HOME_INVENTORY.dumbbell;
    const d = v.dumbbell as Partial<DumbbellSpec> | undefined;
    if (d?.kind === "levyt") dumbbell = { kind: "levyt", handleKg: Number(d.handleKg) || 0, platePairs: nums(d.platePairs) };
    else if (d?.kind === "valitsin") dumbbell = { kind: "valitsin", min: Number(d.min) || 0, max: Number(d.max) || 0, step: Number(d.step) || 1 };
    return {
      items: Array.isArray(v.items) ? v.items.map(String) : HOME_INVENTORY.items,
      dumbbell,
      kettlebells: nums(v.kettlebells),
      barbell: { ...HOME_INVENTORY.barbell, ...(v.barbell ?? {}) },
    };
  } catch {
    return null;
  }
}
