/**
 * Pilvisynkan ydin (#126): lukee pilven kopion, yhdistää sen laitteen omaan ja kirjoittaa
 * tuloksen takaisin, jos se eroaa pilvestä. Gistissä ei ole ehdollista tallennusta, joten
 * samanaikainen kirjoitus kahdelta laitteelta voi jättää toisen muutokset hetkeksi pois
 * pilvestä; laite pitää ne omassa kopiossaan ja kirjoittaa ne uudelleen seuraavassa synkassa.
 * Ei Tauri-riippuvuuksia (käytössä myös puhelimessa).
 */
import { MOBILE_APP_URL } from "../shopping/shareCode";
import { DecryptError, decryptText, encryptText, fromBase64Url, generateKey, toBase64Url } from "./crypto";
import { EMPTY_DOC, mergeDocs, parseDoc, sameDoc, type SyncDoc } from "./doc";
import { SyncError, createGist, readGist, writeGist } from "./gist";

export interface SyncConfig {
  gistId: string;
  token: string;
  /** AES-GCM-avain base64url-muodossa. */
  key: string;
}

/** Gistin luku ja kirjoitus; testeissä korvataan muistissa olevalla. */
export interface GistApi {
  read(token: string, id: string): Promise<string>;
  write(token: string, id: string, data: string): Promise<void>;
  create(token: string, data: string): Promise<string>;
}

export const GITHUB_GIST: GistApi = { read: readGist, write: writeGist, create: createGist };

async function seal(doc: SyncDoc, key: string): Promise<string> {
  return encryptText(JSON.stringify(doc), key);
}

async function open(data: string, key: string): Promise<SyncDoc> {
  let text: string;
  try {
    text = await decryptText(data, key);
  } catch (e) {
    throw new SyncError("avain", e instanceof DecryptError ? e.message : "Pilven tietoja ei voitu avata.");
  }
  const doc = parseDoc(JSON.parse(text));
  if (!doc) throw new SyncError("gist", "Pilven tiedosto on väärän muotoinen.");
  return doc;
}

/** Ottaa synkan käyttöön: luo avaimen ja salaisen gistin, johon laitteen nykyinen data tallennetaan. */
export async function setupSync(token: string, local: SyncDoc, api: GistApi = GITHUB_GIST): Promise<SyncConfig> {
  const key = generateKey();
  const gistId = await api.create(token.trim(), await seal(mergeDocs(local, EMPTY_DOC), key));
  return { gistId, token: token.trim(), key };
}

/**
 * Yksi synkka: palauttaa yhdistetyn dokumentin, jonka laite tallentaa omaksi kopiokseen.
 * `wrote` kertoo, kirjoitettiinko pilveen.
 */
export async function syncDoc(config: SyncConfig, local: SyncDoc, api: GistApi = GITHUB_GIST, now = new Date()): Promise<{ doc: SyncDoc; wrote: boolean }> {
  const remote = await open(await api.read(config.token, config.gistId), config.key);
  const merged = mergeDocs(local, remote, now);
  if (sameDoc(merged, remote)) return { doc: merged, wrote: false };
  await api.write(config.token, config.gistId, await seal(merged, config.key));
  return { doc: merged, wrote: true };
}

const PAIR_PREFIX = "#s=";

/** Yhdistämis-QR:n linkki: gistin tunniste, token ja avain linkin #-osassa (ei lähde palvelimelle). */
export function pairingUrl(config: SyncConfig): string {
  const json = JSON.stringify({ g: config.gistId, t: config.token, k: config.key });
  return MOBILE_APP_URL + PAIR_PREFIX + toBase64Url(new TextEncoder().encode(json));
}

/** Poimii yhdistämistiedot linkistä; null, jos teksti ei ole yhdistämislinkki. */
export function parsePairing(text: string): SyncConfig | null {
  const at = text.indexOf(PAIR_PREFIX);
  if (at < 0) return null;
  try {
    const raw = JSON.parse(new TextDecoder().decode(fromBase64Url(text.slice(at + PAIR_PREFIX.length).trim()))) as { g?: unknown; t?: unknown; k?: unknown };
    if (typeof raw.g !== "string" || typeof raw.t !== "string" || typeof raw.k !== "string") return null;
    return { gistId: raw.g, token: raw.t, key: raw.k };
  } catch {
    return null;
  }
}
