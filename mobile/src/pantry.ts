import type { SharedItem } from "../../src/shopping/shareCode";
import { cancelledIds, stockLabel, type StockOp } from "../../src/stock/stock";
import { FOOD_BY_KEY, packLabel } from "./barcode";
import type { StoredWeek } from "./store";

/**
 * Kotivarasto puhelimessa (#128): varaston tapahtumat ja niiden vaikutus ostoslistaan.
 * Koneen lista on jo valmiiksi vähennetty varastolla listan tekohetkellä, joten puhelin
 * vähentää siitä vain sen jälkeen kotona skannatut tuotteet. Muuten sama varasto
 * vähennettäisiin kahdesti.
 */

/** Koneen listan ryhmä, jossa ovat kokonaan kotoa löytyvät (määrä 0). */
export const HOME_GROUP = "Kotona jo";

const OPS_KEY = "varasto.v1";

export interface StoredStock {
  ops: StockOp[];
  compactedBefore: string | null;
}

export function loadStock(): StoredStock {
  try {
    const raw = JSON.parse(localStorage.getItem(OPS_KEY) ?? "null") as Partial<StoredStock> | null;
    return { ops: Array.isArray(raw?.ops) ? raw.ops : [], compactedBefore: typeof raw?.compactedBefore === "string" ? raw.compactedBefore : null };
  } catch {
    return { ops: [], compactedBefore: null };
  }
}

export function saveStock(stock: StoredStock): void {
  localStorage.setItem(OPS_KEY, JSON.stringify(stock));
}

/** Kotona skannatut grammat ruoittain annetun ajan jälkeen (perutut pois). */
export function homeSince(ops: StockOp[], since: string): Map<string, number> {
  const cancelled = cancelledIds(ops);
  const out = new Map<string, number>();
  for (const o of ops) if (o.kind === "koti" && o.at > since && !cancelled.has(o.id)) out.set(o.foodKey, (out.get(o.foodKey) ?? 0) + o.grams);
  return out;
}

export interface ShownItem extends SharedItem {
  /** Kokonaan kotona: ei ostettavaa. */
  atHome: boolean;
  /** Kotona skannattu määrä, joka vähennettiin rivistä, esim. "kotona 1 × rasia 400 g". */
  homeNote: string | null;
}

/**
 * Listan rivit sellaisina kuin ne näytetään: koneen "Kotona jo" -ryhmän rivit ja kotona
 * skannatut kokonaan kotona, osittain kotona skannatuilta vähennetään kotona oleva määrä.
 */
export function shownItems(week: StoredWeek, ops: StockOp[]): ShownItem[] {
  const homeGroup = week.groups.indexOf(HOME_GROUP);
  const home = week.listAt ? homeSince(ops, week.listAt) : new Map<string, number>();
  return week.items.map((i) => {
    if (i.group === homeGroup || i.grams === 0) return { ...i, atHome: true, homeNote: null };
    const have = i.foodKey && i.grams !== undefined ? Math.min(home.get(i.foodKey) ?? 0, i.grams) : 0;
    if (!have || !i.foodKey || i.grams === undefined) return { ...i, atHome: false, homeNote: null };
    const food = FOOD_BY_KEY.get(i.foodKey);
    const rest = i.grams - have;
    const slack = 0.1 * (food?.pack?.g ?? i.grams);
    const note = `kotona ${food ? stockLabel(food, have) : `${Math.round(have)} g`}`;
    if (rest <= slack) return { ...i, atHome: true, homeNote: note };
    return { ...i, grams: Math.round(rest), amount: packLabel(i.foodKey, Math.round(rest)), atHome: false, homeNote: note };
  });
}
