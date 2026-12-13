/**
 * Ostoslistan siirto puhelimeen (#103). Lista pakataan linkin #-osaan, joka kulkee
 * QR-koodissa työpöytäsovelluksesta puhelinsovellukseen. #-osa ei koskaan lähde
 * palvelimelle, joten listaa ei tallenneta minnekään muualle kuin puhelimeen.
 *
 * Tätä tiedostoa käyttävät sekä työpöytäsovellus että puhelinsovellus (mobile/),
 * joten siinä ei saa olla Tauri- eikä tietokantariippuvuuksia.
 */

import { FOODS, type Food } from "../diet/foods";
import { shoppingAmountLabel } from "../diet/planner";

/** Puhelinsovelluksen osoite (GitHub Pages, #107). */
export const MOBILE_APP_URL = "https://leevi-peltonen.github.io/treenisovellus/";

/** Versio 2 (#124) lisää riveille ruoan tunnisteen ja grammat. Versio 1 avautuu yhä. */
const VERSION = 2;
const HASH_PREFIX = "#l=";

export interface SharedItem {
  name: string;
  /** Valmiiksi muotoiltu määrä, esim. "2 kpl (120 g)". */
  amount: string;
  /** Indeksi `groups`-listaan. */
  group: number;
  /** Ruoan tunniste (`Food.key`), jolla skannattu viivakoodi yhdistetään riviin. Puuttuu version 1 listoista. */
  foodKey?: string;
  /** Tarve syötävinä grammoina, sama yksikkö kuin `shoppingList()`. Puuttuu version 1 listoista. */
  grams?: number;
}

export interface SharedList {
  /** Viikon maanantai muodossa YYYY-MM-DD. */
  week: string;
  /** Tuoteryhmien nimet näyttöjärjestyksessä. */
  groups: string[];
  items: SharedItem[];
}

/** Siirtomuoto: lyhyet avaimet ja rivit taulukkoina pitävät QR-koodin pienenä. */
interface Wire {
  v: number;
  w: string;
  c: string[];
  /** Rivi: nimi, määrä, ryhmä ja versiosta 2 alkaen ruoan tunniste ja grammat. */
  i: ([string, string, number] | [string, string, number, string, number])[];
}

/** Virhe, kun koodi ei ole tämän sovelluksen ostoslista. */
export class ShareCodeError extends Error {}

/** Pakkaa listan base64url-koodiksi. */
export async function encodeShoppingList(list: SharedList): Promise<string> {
  const wire: Wire = {
    v: VERSION,
    w: list.week,
    c: list.groups,
    i: list.items.map((x) => {
      if (x.foodKey === undefined || x.grams === undefined) return [x.name, x.amount, x.group];
      const grams = Math.round(x.grams);
      // Sovelluksen omien ruokien määrä lasketaan puhelimessa uudelleen, mikä pitää QR-koodin pienenä.
      const food = FOOD_BY_KEY.get(x.foodKey);
      const amount = food && shoppingAmountLabel(food, grams) === x.amount ? "" : x.amount;
      return [x.name, amount, x.group, x.foodKey, grams];
    }),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(wire));
  return toBase64Url(await transform(bytes, new CompressionStream("deflate-raw")));
}

/** Purkaa `encodeShoppingList`-koodin. Heittää `ShareCodeError`in, jos koodi ei kelpaa. */
export async function decodeShoppingList(code: string): Promise<SharedList> {
  let wire: unknown;
  try {
    const bytes = await transform(fromBase64Url(code), new DecompressionStream("deflate-raw"));
    wire = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ShareCodeError("Koodi ei ole ostoslista.");
  }
  if (!isObject(wire)) throw new ShareCodeError("Koodi ei ole ostoslista.");
  if (typeof wire.v === "number" && wire.v > VERSION)
    throw new ShareCodeError("Lista on tehty uudemmalla sovellusversiolla. Päivitä puhelinsovellus avaamalla se verkossa.");
  if ((wire.v !== 1 && wire.v !== VERSION) || !isWire(wire)) throw new ShareCodeError("Koodi ei ole ostoslista.");
  return {
    week: wire.w,
    groups: wire.c,
    items: wire.i.map((r) => (r.length === 5 ? { name: r[0], amount: r[1] || amountFor(r[3], r[4]), group: r[2], foodKey: r[3], grams: r[4] } : { name: r[0], amount: r[1], group: r[2] })),
  };
}

/** Koko linkki, joka laitetaan QR-koodiin. */
export function shareUrl(code: string): string {
  return MOBILE_APP_URL + HASH_PREFIX + code;
}

/**
 * Poimii koodin linkistä (`...#l=<koodi>`) tai pelkästä koodista. Palauttaa null, jos
 * tekstissä ei ole koodia.
 */
export function codeFromText(text: string): string | null {
  const t = text.trim();
  const at = t.indexOf(HASH_PREFIX);
  const code = at >= 0 ? t.slice(at + HASH_PREFIX.length) : t;
  return /^[A-Za-z0-9_-]{8,}$/.test(code) ? code : null;
}

const FOOD_BY_KEY = new Map<string, Food>(FOODS.map((f) => [f.key, f]));

function amountFor(key: string, grams: number): string {
  const food = FOOD_BY_KEY.get(key);
  return food ? shoppingAmountLabel(food, grams) : `${grams} g`;
}

async function transform(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null;
}

function isWire(x: Record<string, unknown>): x is Record<string, unknown> & Wire {
  const { w, c, i } = x;
  return (
    typeof w === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(w) &&
    Array.isArray(c) &&
    c.every((g) => typeof g === "string") &&
    Array.isArray(i) &&
    i.every(
      (r) =>
        Array.isArray(r) &&
        (r.length === 3 || (r.length === 5 && typeof r[3] === "string" && typeof r[4] === "number" && r[4] >= 0)) &&
        typeof r[0] === "string" &&
        typeof r[1] === "string" &&
        Number.isInteger(r[2]) &&
        r[2] >= 0 &&
        r[2] < c.length,
    )
  );
}
