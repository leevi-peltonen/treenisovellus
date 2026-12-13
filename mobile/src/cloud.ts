import { EMPTY_DOC, type SyncDoc, type SyncedFood, type SyncedList } from "../../src/sync/doc";
import { syncDoc, type SyncConfig } from "../../src/sync/engine";
import type { EanLinks } from "./barcode";
import type { StoredStock } from "./pantry";

/**
 * Puhelimen pilvisynkka (#127): yhdistämistiedot tulevat koneen QR-koodista ja tallentuvat
 * vain tämän Koti-valikon sovelluksen `localStorage`en.
 */

const CONFIG_KEY = "pilvi.yhteys.v1";
const SHARED_KEY = "pilvi.jaettu.v1";
const PENDING_KEY = "pilvi.odottaa";

export function loadConfig(): SyncConfig | null {
  try {
    const raw = JSON.parse(localStorage.getItem(CONFIG_KEY) ?? "null") as Partial<SyncConfig> | null;
    return raw && typeof raw.gistId === "string" && typeof raw.token === "string" && typeof raw.key === "string" ? (raw as SyncConfig) : null;
  } catch {
    return null;
  }
}

export function saveConfig(config: SyncConfig | null): void {
  if (config) localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  else localStorage.removeItem(CONFIG_KEY);
}

/** Koneelta tulleet viikkolistat ja omat ruoat (puhelin ei muuta niitä). */
export interface SharedFromDesktop {
  lists: Record<string, SyncedList>;
  foods: SyncedFood[];
}

export function loadShared(): SharedFromDesktop {
  try {
    const raw = JSON.parse(localStorage.getItem(SHARED_KEY) ?? "null") as Partial<SharedFromDesktop> | null;
    return { lists: raw?.lists ?? {}, foods: Array.isArray(raw?.foods) ? raw.foods : [] };
  } catch {
    return { lists: {}, foods: [] };
  }
}

export function saveShared(s: SharedFromDesktop): void {
  localStorage.setItem(SHARED_KEY, JSON.stringify(s));
}

/** Montako muutosta odottaa pilveen lähtöä. */
export function loadPending(): number {
  return Number(localStorage.getItem(PENDING_KEY) ?? 0) || 0;
}

export function savePending(n: number): void {
  localStorage.setItem(PENDING_KEY, String(n));
}

/** Puhelimen oma kopio synkkadokumentista. */
export function localDoc(stock: StoredStock, links: EanLinks, shared: SharedFromDesktop): SyncDoc {
  return { ...EMPTY_DOC, ops: stock.ops, compactedBefore: stock.compactedBefore, links: Object.values(links), lists: shared.lists, foods: shared.foods };
}

/** Synkkaa ja palauttaa yhdistetyn dokumentin osat puhelimen tallennusmuodossa. */
export async function syncPhone(config: SyncConfig, stock: StoredStock, links: EanLinks, shared: SharedFromDesktop) {
  const { doc } = await syncDoc(config, localDoc(stock, links, shared));
  return {
    stock: { ops: doc.ops, compactedBefore: doc.compactedBefore } as StoredStock,
    links: Object.fromEntries(doc.links.map((l) => [l.ean, l])) as EanLinks,
    shared: { lists: doc.lists, foods: doc.foods } as SharedFromDesktop,
  };
}
