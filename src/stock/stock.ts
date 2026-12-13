/**
 * Kotivarasto (#128, #129): varasto tallennetaan tapahtumina, ei saldoina, koska kone ja
 * puhelin voivat muuttaa sitä yhtä aikaa. Tapahtumat yhdistetään laitteiden välillä
 * tunnisteen mukaan (ks. `src/sync/doc.ts`), ja saldo lasketaan niistä. Yksikkö on
 * syötävät grammat, sama kuin `shoppingList()` ja `PACKS` käyttävät.
 *
 * Tätä tiedostoa käyttävät sekä työpöytä- että puhelinsovellus, joten siinä ei saa olla
 * Tauri- eikä tietokantariippuvuuksia.
 */
import { amountLabel } from "../diet/planner";
import type { Food } from "../diet/foods";

export type StockKind =
  /** Skannaus kaupassa: pakkaus ostettu. */
  | "osto"
  /** Skannaus kotona tai käsin lisätty. */
  | "koti"
  /** Suunnitelman ateria kirjattu syödyksi (#130). */
  | "syoty"
  /** Saldo asetetaan annettuun arvoon ("Loppui" = 0, määrän korjaus). */
  | "asetus"
  /** Mitätöi `ref`-kentän tapahtuman (Peru-nappi, aterian kirjauksen poisto). */
  | "peru";

export type Device = "kone" | "puhelin";

export interface StockOp {
  /** Satunnainen tunniste; sama tapahtuma kahdelta laitteelta yhdistyy yhdeksi. */
  id: string;
  /** ISO-aikaleima. */
  at: string;
  device: Device;
  foodKey: string;
  /** Lisäys tai vähennys syötävinä grammoina (aina ≥ 0); `asetus`-tapahtumassa uusi saldo. */
  grams: number;
  kind: StockKind;
  /** `peru`: mitätöitävän tapahtuman id. `syoty`: kirjatun aterian tunniste (`mealRef`). `osto`: viikon maanantai. */
  ref?: string;
  /** Skannattu viivakoodi, jos tapahtuma tuli skannauksesta. */
  ean?: string;
}

/** Opittu viivakoodi (#125): joko ruoka pakkauskokoineen tai oma tuote (ei ruoka). */
export type EanLink = FoodLink | OwnLink;

export interface FoodLink {
  ean: string;
  kind: "ruoka";
  foodKey: string;
  /** Pakkauksen syötävät grammat, sama yksikkö kuin ostoslistassa (esim. pussi 400 g pastaa = 1 000 g). */
  grams: number;
  /** Pakkauksen merkintä, esim. "rasia 400 g". */
  label: string;
  /** Tuotteen nimi kaupassa, esim. Open Food Factsista. */
  name: string;
  updatedAt: string;
}

export interface OwnLink {
  ean: string;
  kind: "oma";
  /** Oman tuotteen nimi, esim. "Talouspaperi". */
  name: string;
  updatedAt: string;
}

/** Uusi tapahtuma satunnaisella tunnisteella. */
export function newOp(op: Omit<StockOp, "id" | "at"> & { at?: string }): StockOp {
  return { id: randomId(), at: op.at ?? new Date().toISOString(), ...op };
}

export function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return [...bytes].map((b) => b.toString(36).padStart(2, "0")).join("");
}

/** Järjestys, jossa tapahtumat lasketaan: aika, sitten tunniste (sama tulos kaikilla laitteilla). */
const byTime = (a: StockOp, b: StockOp) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Perutut tapahtumat (`peru`-tapahtumien kohteet). */
export function cancelledIds(ops: StockOp[]): Set<string> {
  return new Set(ops.filter((o) => o.kind === "peru" && o.ref).map((o) => o.ref as string));
}

/**
 * Saldo ruoittain syötävinä grammoina. `asetus` asettaa saldon, muut lisäävät tai vähentävät,
 * eikä saldo mene koskaan alle nollan. Nollasaldot jätetään pois.
 */
export function stockLevels(ops: StockOp[]): Map<string, number> {
  const cancelled = cancelledIds(ops);
  const levels = new Map<string, number>();
  for (const o of [...ops].sort(byTime)) {
    if (o.kind === "peru" || cancelled.has(o.id)) continue;
    const cur = levels.get(o.foodKey) ?? 0;
    const next = o.kind === "asetus" ? o.grams : o.kind === "syoty" ? cur - o.grams : cur + o.grams;
    levels.set(o.foodKey, Math.max(0, next));
  }
  for (const [k, v] of levels) if (v < 0.5) levels.delete(k);
  return levels;
}

/** Näin vanhat tapahtumat tiivistetään saldoksi, jotta pilvitiedosto pysyy pienenä. */
export const COMPACT_DAYS = 60;

/**
 * Tiivistää yli 60 päivää vanhat tapahtumat yhdeksi `asetus`-tapahtumaksi ruokaa kohden.
 * Raja pyöristetään kuukauden alkuun ja tunnisteet johdetaan siitä, jotta kaksi laitetta
 * tuottaa saman tuloksen. Palauttaa rajan, jota vanhemmat tapahtumat voi jättää pois.
 */
export function compactOps(ops: StockOp[], now: Date): { ops: StockOp[]; before: string | null } {
  const limit = new Date(now.getTime() - COMPACT_DAYS * 86_400_000);
  const cutoff = new Date(Date.UTC(limit.getUTCFullYear(), limit.getUTCMonth(), 1)).toISOString();
  const old = ops.filter((o) => o.at < cutoff);
  if (old.length === 0) return { ops, before: null };
  // Peruttu uusi tapahtuma voi viitata vanhaan, joten vanhojen saldo lasketaan vanhoista ja
  // uusien perutuista kohteista vain ne, jotka ovat vanhoja.
  const levels = stockLevels(old.concat(ops.filter((o) => o.kind === "peru" && o.at >= cutoff && old.some((x) => x.id === o.ref))));
  const snapshot = [...levels].map(([foodKey, grams]) => ({
    id: `tiivistys:${cutoff.slice(0, 10)}:${foodKey}`,
    at: cutoff,
    device: "kone" as const,
    foodKey,
    grams: Math.round(grams),
    kind: "asetus" as const,
  }));
  // Muut kuin tiivistettävät ruoat nollataan, jotta vanha saldo ei palaa yhdistettäessä.
  const zeroed = [...new Set(old.map((o) => o.foodKey))]
    .filter((k) => !levels.has(k))
    .map((foodKey) => ({ id: `tiivistys:${cutoff.slice(0, 10)}:${foodKey}`, at: cutoff, device: "kone" as const, foodKey, grams: 0, kind: "asetus" as const }));
  return { ops: [...snapshot, ...zeroed, ...ops.filter((o) => o.at >= cutoff)], before: cutoff };
}

// --- Ostoslista miinus varasto (#129) ----------------------------------------------------

export interface StockRow {
  food: Food;
  /** Ostettava määrä. */
  grams: number;
  /** Kotona oleva määrä, joka vähennettiin. */
  have: number;
}

/**
 * Vähentää varaston ostoslistasta. Kokonaan kotoa löytyvät (alle 10 %:n vajaus pakkauksesta
 * tai tarpeesta kelpaa, kuten ostoslistan pyöristyksessä) siirtyvät `atHome`-listaan.
 */
export function subtractStock(list: { food: Food; grams: number }[], stock: Map<string, number>): { buy: StockRow[]; atHome: StockRow[] } {
  const buy: StockRow[] = [];
  const atHome: StockRow[] = [];
  for (const x of list) {
    const have = Math.min(stock.get(x.food.key) ?? 0, x.grams);
    const need = x.grams - have;
    const slack = 0.1 * (x.food.pack?.g ?? x.grams);
    if (have > 0 && need <= slack) atHome.push({ food: x.food, grams: 0, have: x.grams });
    else buy.push({ food: x.food, grams: need, have });
  }
  return { buy, atHome };
}

/** Varaston määrä luettavassa muodossa: pakkauksina "1,5 × pussi 400 g", muuten "350 g" tai "2 kpl (120 g)". */
export function stockLabel(food: Pick<Food, "countable" | "portion" | "pack">, grams: number): string {
  if (food.pack) {
    const n = Math.round((grams / food.pack.g) * 10) / 10;
    return `${n.toLocaleString("fi-FI")} × ${food.pack.label}`;
  }
  return amountLabel(food, grams);
}
