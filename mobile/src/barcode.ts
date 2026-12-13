import { FOODS, type Food } from "../../src/diet/foods";
import { shoppingAmountLabel } from "../../src/diet/planner";
import type { SharedItem } from "../../src/shopping/shareCode";
import { itemKey, type StoredWeek } from "./store";

/**
 * Viivakoodit kaupassa (#125): sovellus oppii jokaisen EAN-koodin kerran, ja sen jälkeen
 * skannaus ruksii ostoslistan rivin. Tiedoston funktiot ovat puhtaita, jotta ne voi testata.
 */

/** Opittu viivakoodi: joko ruoka pakkauskokoineen tai oma tuote (ei ruoka). */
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

export type EanLinks = Record<string, EanLink>;

const LINKS_KEY = "viivakoodit.v1";

export function loadLinks(): EanLinks {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(LINKS_KEY) ?? "{}");
    return typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as EanLinks) : {};
  } catch {
    return {};
  }
}

export function saveLinks(links: EanLinks): void {
  localStorage.setItem(LINKS_KEY, JSON.stringify(links));
}

// --- Koodin tunnistus ------------------------------------------------------------------

/** Tarkistaa EAN-8/EAN-13/UPC-A-koodin tarkistusnumeron. */
export function isValidEan(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop() as number;
  // Painot 3 ja 1 vuorottelevat oikealta laskien tarkistusnumeroa edeltävästä alkaen.
  const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** UPC-A (12 numeroa) on EAN-13 ilman etunollaa; tallennetaan aina 13-numeroisena. */
export function normalizeEan(code: string): string {
  return code.length === 12 ? "0" + code : code;
}

/**
 * Kaupan oma koodi (EAN-13, alkaa 2): punnitut tuotteet, joiden koodissa on paino tai hinta.
 * Sama tuote saa joka kerta eri koodin, joten niitä ei opita.
 */
export function isStoreCode(ean: string): boolean {
  return ean.length === 13 && ean.startsWith("2");
}

// --- Ruoan ehdotus ---------------------------------------------------------------------

export const FOOD_BY_KEY = new Map<string, Food>(FOODS.map((f) => [f.key, f]));

const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-zåäö0-9]+/)
    .filter((w) => w.length >= 3);

/**
 * Ehdottaa ruokia kaupan tuotenimen perusteella: ruoan nimen sanat, jotka löytyvät tuotenimestä
 * (esim. "Atria jauheliha 10 % 400 g" → Jauheliha). Ostoslistan avoimet rivit ensin.
 */
export function suggestFoods(productName: string, foods: Food[], openKeys: string[] = []): Food[] {
  const name = productName.toLowerCase();
  const scored = foods
    .map((f) => {
      const ws = words(f.name);
      const hit = ws.filter((w) => name.includes(w));
      // Ensimmäinen sana on ruoan "pääsana" (Jauheliha, nauta), joten se painaa eniten, ja pidempi
      // osuma voittaa tasatilanteen (täysjyväpasta ennen pastaa).
      const first = ws[0] && name.includes(ws[0]) ? 2 : 0;
      return { f, score: hit.length + first + hit.join("").length / 100 };
    })
    .filter((x) => x.score > 0);
  const open = new Set(openKeys);
  return scored.sort((a, b) => Number(open.has(b.f.key)) - Number(open.has(a.f.key)) || b.score - a.score).map((x) => x.f);
}

/**
 * Pakkauksen oletuskoko ruoalle: ruoan oma kauppapakkaus, muuten Open Food Factsin
 * grammamäärä, muuten tavallinen annos tai 100 g.
 */
export function defaultPack(food: Food, offGrams: number | null): { grams: number; label: string } {
  if (food.pack) return { grams: food.pack.g, label: food.pack.label };
  if (offGrams && offGrams > 0) return { grams: Math.round(offGrams), label: `${Math.round(offGrams)} g` };
  if (food.portion) return { grams: food.portion.g, label: `1 ${food.portion.name}` };
  return { grams: 100, label: "100 g" };
}

// --- Open Food Facts -------------------------------------------------------------------

export interface OffProduct {
  name: string;
  /** Pakkauksen koko grammoina, jos ilmoitettu grammoina tai kiloina. */
  grams: number | null;
  quantity: string;
}

/**
 * Hakee tuotteen nimen Open Food Factsista. Palauttaa null, jos tuotetta ei löydy tai haku ei
 * onnistu (ei verkkoa, palvelu estää selainkutsun); silloin nimi kirjoitetaan itse.
 */
export async function lookupOff(ean: string, signal?: AbortSignal): Promise<OffProduct | null> {
  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${ean}.json?fields=product_name_fi,product_name,brands,quantity,product_quantity,product_quantity_unit`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    return parseOff(await res.json());
  } catch {
    return null;
  }
}

export function parseOff(json: unknown): OffProduct | null {
  if (typeof json !== "object" || json === null) return null;
  const p = (json as { product?: Record<string, unknown> }).product;
  if (!p) return null;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const base = str(p.product_name_fi) || str(p.product_name);
  if (!base) return null;
  const brand = str(p.brands).split(",")[0].trim();
  const quantity = str(p.quantity);
  const name = [brand && !base.toLowerCase().includes(brand.toLowerCase()) ? brand : "", base, quantity && !base.includes(quantity) ? quantity : ""]
    .filter(Boolean)
    .join(" ");
  const q = Number(p.product_quantity);
  const unit = str(p.product_quantity_unit).toLowerCase();
  const grams = Number.isFinite(q) && q > 0 && (unit === "g" || unit === "") ? q : Number.isFinite(q) && q > 0 && unit === "kg" ? q * 1000 : null;
  return { name, grams, quantity };
}

// --- Skannaus ostoslistalle ------------------------------------------------------------

/** Rivi, johon skannattu tuote osuu: v2-listoissa ruoan tunnisteella, v1-listoissa nimellä. */
export function findItem(week: StoredWeek, foodKey: string): SharedItem | undefined {
  const name = FOOD_BY_KEY.get(foodKey)?.name;
  return week.items.find((i) => i.foodKey === foodKey) ?? week.items.find((i) => i.foodKey === undefined && name !== undefined && i.name === name);
}

/** Paljonko riville tarvitaan grammoina; v1-listoissa (ei grammoja) yksi skannaus riittää. */
function needGrams(item: SharedItem): number | null {
  return item.grams ?? null;
}

/** Pakkauksina myytävän rivin tarve pakkauksina (sama pyöristys kuin ostoslistassa), muuten null. */
export function packsNeeded(item: SharedItem): number | null {
  const food = item.foodKey ? FOOD_BY_KEY.get(item.foodKey) : undefined;
  if (!food?.pack || item.grams === undefined) return null;
  return Math.max(1, Math.ceil(item.grams / food.pack.g - 0.1));
}

/** Onko skannattu määrä riittävä: pieni vajaus (alle 10 % pakkauksesta tai tarpeesta) kelpaa. */
export function isEnough(item: SharedItem, scannedGrams: number): boolean {
  const need = needGrams(item);
  if (need === null) return scannedGrams > 0;
  const food = item.foodKey ? FOOD_BY_KEY.get(item.foodKey) : undefined;
  const slack = 0.1 * (food?.pack?.g ?? need);
  return scannedGrams >= need - slack;
}

/** Edistyminen riville, esim. "1/2" pakkauksina tai "300 / 500 g"; null, kun skannauksia ei ole. */
export function progressLabel(item: SharedItem, scannedGrams: number): string | null {
  if (!scannedGrams) return null;
  const food = item.foodKey ? FOOD_BY_KEY.get(item.foodKey) : undefined;
  const packs = packsNeeded(item);
  if (packs !== null && food?.pack) return `${Math.round(scannedGrams / food.pack.g)}/${packs}`;
  if (item.grams === undefined) return null;
  return `${Math.round(scannedGrams)} / ${item.grams} g`;
}

export interface ScanResult {
  week: StoredWeek;
  /** Mitä tapahtui, näytetään ilmoituksena. */
  message: string;
  /** Osuiko skannaus listan riviin (false: tuote ei ole listalla). */
  hit: boolean;
}

/**
 * Kirjaa skannatun pakkauksen viikon listalle: lisää grammat riville ja ruksii sen, kun
 * tarve täyttyy. Oma tuote ruksii saman nimisen oman rivin.
 */
export function applyScan(week: StoredWeek, link: { kind: "ruoka"; foodKey: string; grams: number } | { kind: "oma"; name: string }): ScanResult {
  if (link.kind === "oma") {
    const own = week.own.find((o) => o.name.toLowerCase() === link.name.toLowerCase());
    if (!own) return { week, message: `${link.name} ei ole listalla`, hit: false };
    const key = `oma:${own.id}`;
    const checked = week.checked.includes(key) ? week.checked : [...week.checked, key];
    return { week: { ...week, checked }, message: `${own.name} ✓`, hit: true };
  }
  const item = findItem(week, link.foodKey);
  const foodName = FOOD_BY_KEY.get(link.foodKey)?.name ?? link.foodKey;
  if (!item) return { week, message: `${foodName} ei ole listalla`, hit: false };
  const key = itemKey(item);
  const scanned = { ...(week.scanned ?? {}) };
  scanned[key] = (scanned[key] ?? 0) + link.grams;
  const done = isEnough(item, scanned[key]);
  const checked = done && !week.checked.includes(key) ? [...week.checked, key] : week.checked;
  const progress = progressLabel(item, scanned[key]);
  const message = `${item.name}${done ? " ✓" : ""}${progress ? ` ${progress}` : ""}`;
  return { week: { ...week, scanned, checked }, message, hit: true };
}

/** Grammat luettavassa muodossa ruoan kauppapakkauksen mukaan, esim. "1 × rasia 400 g". */
export function packLabel(foodKey: string, grams: number): string {
  const food = FOOD_BY_KEY.get(foodKey);
  return food ? shoppingAmountLabel(food, grams) : `${grams} g`;
}
