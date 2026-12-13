/**
 * Synkkadokumentin salaus (#126): AES-GCM 256 WebCrypto-rajapinnalla. Avain luodaan koneella
 * ja kulkee puhelimeen vain yhdistämis-QR:ssä, joten gistin sisältöä ei voi lukea ilman sitä,
 * vaikka gistin osoite vuotaisi. Ei Tauri-riippuvuuksia (käytössä myös puhelimessa).
 */

/** Uusi satunnainen 256-bittinen avain base64url-muodossa. */
export function generateKey(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

/** Virhe, kun avain ei avaa sisältöä (väärä avain tai rikkinäinen data). */
export class DecryptError extends Error {}

async function importKey(key: string): Promise<CryptoKey> {
  const raw = fromBase64Url(key);
  if (raw.length !== 32) throw new DecryptError("Salausavain on väärän muotoinen.");
  return crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Pakkaa ja salaa tekstin: tulos on base64url(iv 12 tavua + salattu data). */
export async function encryptText(text: string, key: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const packed = await transform(new TextEncoder().encode(text), new CompressionStream("deflate-raw"));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importKey(key), packed as BufferSource));
  const out = new Uint8Array(iv.length + sealed.length);
  out.set(iv);
  out.set(sealed, iv.length);
  return toBase64Url(out);
}

/** Purkaa `encryptText`-tuloksen. Heittää `DecryptError`in, jos avain on väärä. */
export async function decryptText(data: string, key: string): Promise<string> {
  try {
    const bytes = fromBase64Url(data);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.subarray(0, 12) as BufferSource },
      await importKey(key),
      bytes.subarray(12) as BufferSource,
    );
    return new TextDecoder().decode(await transform(new Uint8Array(plain), new DecompressionStream("deflate-raw")));
  } catch (e) {
    if (e instanceof DecryptError) throw e;
    throw new DecryptError("Pilven tietoja ei voitu avata. Yhdistä laite uudelleen.");
  }
}

async function transform(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
