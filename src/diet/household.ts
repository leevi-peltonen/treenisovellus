/**
 * Talous ja satsiruoat (#121): ketkä muut syövät samoja lämpimiä ruokia ja millä aterioilla
 * satsiruokaa syödään. Satsin riittävyys lasketaan koko talouden energiantarpeesta.
 */
import type { Slot } from "./calc";

export interface HouseholdMember {
  name: string;
  /** Energiantarve, kcal/vrk. */
  kcal: number;
}

/** Millä aterioilla syödään satsiruokaa: lounaalla ja päivällisellä, vain päivällisellä vai ei lainkaan. */
export type BatchMode = "molemmat" | "paivallinen" | "pois";

export interface Household {
  /** Muut syöjät kuin käyttäjä itse. */
  members: HouseholdMember[];
  batch: BatchMode;
}

/** Asetusavain (settings-taulu), johon talous tallennetaan JSONina. */
export const HOUSEHOLD_KEY = "diet.household";

/** Oletuksena sovellus kokkaa satseja yhdelle, jotta tähteet toimivat ilman asetuksia. */
export const DEFAULT_HOUSEHOLD: Household = { members: [], batch: "molemmat" };

export const BATCH_LABELS: Record<BatchMode, string> = {
  molemmat: "Lounaalla ja päivällisellä",
  paivallinen: "Vain päivällisellä",
  pois: "Ei satsiruokia (uusi ruoka joka aterialle)",
};

export const BATCH_SLOTS: Record<BatchMode, Slot[]> = {
  molemmat: ["lounas", "paivallinen"],
  paivallinen: ["paivallinen"],
  pois: [],
};

/** Valmiit syöjät lisäyspainikkeisiin; arviot aikuisen keskimääräisestä tarpeesta. */
export const MEMBER_PRESETS: HouseholdMember[] = [
  { name: "Aikuinen nainen", kcal: 2000 },
  { name: "Aikuinen mies", kcal: 2500 },
  { name: "Lapsi", kcal: 1500 },
];

const MIN_MEMBER_KCAL = 500;
const MAX_MEMBER_KCAL = 6000;

/** Tallennettu asetus luettavaksi; rikkinäinen arvo palauttaa oletuksen, jottei näkymä kaadu. */
export function parseHousehold(raw: string | null): Household {
  if (!raw) return DEFAULT_HOUSEHOLD;
  try {
    const v = JSON.parse(raw) as { members?: unknown; batch?: unknown };
    const members = Array.isArray(v.members)
      ? v.members
          .filter((m): m is { name: unknown; kcal: unknown } => typeof m === "object" && m !== null)
          .filter((m) => typeof m.kcal === "number" && Number.isFinite(m.kcal))
          .map((m) => ({
            name: typeof m.name === "string" ? m.name : "",
            kcal: Math.min(MAX_MEMBER_KCAL, Math.max(MIN_MEMBER_KCAL, Math.round(m.kcal as number))),
          }))
      : [];
    const batch = typeof v.batch === "string" && v.batch in BATCH_SLOTS ? (v.batch as BatchMode) : DEFAULT_HOUSEHOLD.batch;
    return { members, batch };
  } catch {
    return DEFAULT_HOUSEHOLD;
  }
}

export const serializeHousehold = (h: Household) => JSON.stringify(h);

/** Talouden energiantarve yhteensä, kun käyttäjän oma tarve on `ownKcal`. */
export const householdKcal = (h: Household, ownKcal: number) => ownKcal + h.members.reduce((s, m) => s + m.kcal, 0);
