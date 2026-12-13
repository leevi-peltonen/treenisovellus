/**
 * Pilvisynkan dokumentti (#126): kaikki, mitä kone ja puhelin jakavat. Dokumentti on
 * salattuna yhdessä salaisessa GitHub Gistissä (ks. `gist.ts`, `crypto.ts`), ja jokainen
 * laite pitää siitä oman kopionsa. Synkassa kopiot yhdistetään (`mergeDocs`), joten
 * laitteet voivat muuttaa dataa yhtä aikaa ja ilman verkkoa.
 *
 * Tätä tiedostoa käyttävät sekä työpöytä- että puhelinsovellus, joten siinä ei saa olla
 * Tauri- eikä tietokantariippuvuuksia.
 */
import type { SharedList } from "../shopping/shareCode";
import { compactOps, type EanLink, type StockOp } from "../stock/stock";

export const DOC_VERSION = 1;

/** Koneen viikon ostoslista puhelimelle. */
export interface SyncedList {
  list: SharedList;
  updatedAt: string;
}

/** Koneen oma ruoka (tietokannan `foods`-taulu), jotta puhelin osaa näyttää sen nimen. */
export interface SyncedFood {
  key: string;
  name: string;
}

export interface SyncDoc {
  v: number;
  /** Varaston tapahtumat (unioni tunnisteen mukaan). */
  ops: StockOp[];
  /** Tätä vanhemmat tapahtumat on tiivistetty saldoksi (`compactOps`). */
  compactedBefore: string | null;
  /** Opitut viivakoodit (uusin `updatedAt` voittaa). */
  links: EanLink[];
  /** Viikon ostoslistat viikon maanantain mukaan (uusin `updatedAt` voittaa). */
  lists: Record<string, SyncedList>;
  foods: SyncedFood[];
}

export const EMPTY_DOC: SyncDoc = { v: DOC_VERSION, ops: [], compactedBefore: null, links: [], lists: {}, foods: [] };

/** Viikkolistat, joiden maanantai on tätä vanhempi, poistetaan pilvestä. */
const KEEP_LIST_DAYS = 28;

/**
 * Yhdistää kaksi kopiota: tapahtumat unionina tunnisteen mukaan, viivakoodit ja viikkolistat
 * uusimman muutosajan mukaan. Tulos on sama kummassakin järjestyksessä.
 */
export function mergeDocs(a: SyncDoc, b: SyncDoc, now = new Date()): SyncDoc {
  const before = maxIso(a.compactedBefore, b.compactedBefore);
  const ops = new Map<string, StockOp>();
  for (const o of [...a.ops, ...b.ops]) if (!before || o.at >= before || o.id.startsWith("tiivistys:")) ops.set(o.id, o);
  let merged = [...ops.values()].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  const compacted = compactOps(merged, now);
  merged = compacted.ops;
  // Vanhempi tiivistys jää turhaksi, kun uudempi on tehty.
  const cutoff = maxIso(before, compacted.before);
  if (cutoff) merged = merged.filter((o) => o.at >= cutoff);
  merged.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : x.id < y.id ? -1 : x.id > y.id ? 1 : 0));

  const links = new Map<string, EanLink>();
  for (const l of [...a.links, ...b.links]) {
    const cur = links.get(l.ean);
    if (!cur || l.updatedAt > cur.updatedAt) links.set(l.ean, l);
  }

  const limit = new Date(now.getTime() - KEEP_LIST_DAYS * 86_400_000).toISOString().slice(0, 10);
  const lists: Record<string, SyncedList> = {};
  for (const [week, l] of [...Object.entries(a.lists), ...Object.entries(b.lists)]) {
    if (week < limit) continue;
    if (!lists[week] || l.updatedAt > lists[week].updatedAt) lists[week] = l;
  }

  const foods = new Map<string, SyncedFood>();
  for (const f of [...a.foods, ...b.foods]) foods.set(f.key, f);

  return {
    v: DOC_VERSION,
    ops: merged,
    compactedBefore: cutoff,
    links: [...links.values()].sort((x, y) => (x.ean < y.ean ? -1 : 1)),
    lists: Object.fromEntries(Object.entries(lists).sort(([x], [y]) => (x < y ? -1 : 1))),
    foods: [...foods.values()].sort((x, y) => (x.key < y.key ? -1 : 1)),
  };
}

/** Ovatko kopiot sisällöltään samat (silloin pilveen ei tarvitse kirjoittaa). */
export function sameDoc(a: SyncDoc, b: SyncDoc): boolean {
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

function normalize(d: SyncDoc): SyncDoc {
  return mergeDocs(d, EMPTY_DOC, new Date(0));
}

/** Tarkistaa pilvestä luetun dokumentin muodon; tuntematon tai rikkinäinen palauttaa null. */
export function parseDoc(raw: unknown): SyncDoc | null {
  if (typeof raw !== "object" || raw === null) return null;
  const d = raw as Partial<SyncDoc>;
  if (typeof d.v !== "number" || !Array.isArray(d.ops) || !Array.isArray(d.links) || typeof d.lists !== "object" || d.lists === null) return null;
  return {
    v: d.v,
    ops: d.ops.filter(
      (o): o is StockOp => typeof o?.id === "string" && typeof o.foodKey === "string" && typeof o.grams === "number" && typeof o.at === "string",
    ),
    compactedBefore: typeof d.compactedBefore === "string" ? d.compactedBefore : null,
    links: d.links,
    lists: d.lists,
    foods: Array.isArray(d.foods) ? d.foods : [],
  };
}

function maxIso(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}
