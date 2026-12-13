import type { SharedItem, SharedList } from "../../src/shopping/shareCode";
import { addDays } from "../../src/training/dates";

/** Puhelimeen tallennettu viikon lista (#105). */
export interface StoredWeek {
  week: string;
  groups: string[];
  items: SharedItem[];
  /** Ruksitut: listan tuotteet nimellä, omat tuotteet `oma:<id>`. */
  checked: string[];
  own: OwnItem[];
  /** Kaupassa skannatut syötävät grammat riveittäin (#125); rivi ruksitaan, kun tarve täyttyy. */
  scanned?: Record<string, number>;
  /** Milloin lista tehtiin koneella tai tuotiin (#128): sitä myöhemmin kotona skannatut vähennetään listasta. */
  listAt?: string;
}

export interface OwnItem {
  id: string;
  name: string;
}

export type Weeks = Record<string, StoredWeek>;

const STORAGE_KEY = "ostoslista.v1";
/** Näin vanhat viikot (viikon maanantaista laskien) poistetaan automaattisesti. */
const KEEP_DAYS = 28;

export const itemKey = (item: SharedItem) => item.name;
export const ownKey = (item: OwnItem) => `oma:${item.id}`;

/**
 * Yhdistää tuodun listan samalle viikolle jo tallennettuun: ruksi säilyy, jos sama tuote
 * on uudessakin listassa, ja omat tuotteet ruksineen säilyvät aina.
 */
export function mergeImport(prev: StoredWeek | undefined, list: SharedList, listAt = new Date().toISOString()): StoredWeek {
  const names = new Set(list.items.map(itemKey));
  const own = prev?.own ?? [];
  const ownKeys = new Set(own.map(ownKey));
  const checked = (prev?.checked ?? []).filter((k) => names.has(k) || ownKeys.has(k));
  const scanned = Object.fromEntries(Object.entries(prev?.scanned ?? {}).filter(([k]) => names.has(k)));
  return { week: list.week, groups: list.groups, items: list.items, checked, own, scanned, listAt };
}

/** Poistaa viikot, joiden maanantai on yli neljä viikkoa ennen kuluvan viikon maanantaita. */
export function pruneOld(weeks: Weeks, currentWeek: string): Weeks {
  const limit = addDays(currentWeek, -KEEP_DAYS);
  return Object.fromEntries(Object.entries(weeks).filter(([w]) => w >= limit));
}

/** Oletuksena näytettävä viikko: kuluva viikko, jos se on tallessa, muuten uusin. */
export function defaultWeek(weeks: Weeks, currentWeek: string): string | null {
  if (weeks[currentWeek]) return currentWeek;
  const all = Object.keys(weeks).sort();
  const upcoming = all.find((w) => w > currentWeek);
  return upcoming ?? all[all.length - 1] ?? null;
}

/** Vaihtaa ruksin. Ruksin poisto nollaa myös rivin skannaukset, jotta laskenta alkaa alusta. */
export function toggle(week: StoredWeek, key: string): StoredWeek {
  if (!week.checked.includes(key)) return { ...week, checked: [...week.checked, key] };
  const scanned = { ...(week.scanned ?? {}) };
  delete scanned[key];
  return { ...week, checked: week.checked.filter((k) => k !== key), scanned };
}

/** Poistaa kaikki ruksit ja skannaukset. */
export function clearChecks(week: StoredWeek): StoredWeek {
  return { ...week, checked: [], scanned: {} };
}

export function addOwn(week: StoredWeek, name: string, id: string): StoredWeek {
  return { ...week, own: [...week.own, { id, name }] };
}

export function removeOwn(week: StoredWeek, id: string): StoredWeek {
  return { ...week, own: week.own.filter((o) => o.id !== id), checked: week.checked.filter((k) => k !== `oma:${id}`) };
}

export function loadWeeks(): Weeks {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Weeks) : {};
  } catch {
    return {};
  }
}

export function saveWeeks(weeks: Weeks): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(weeks));
}
