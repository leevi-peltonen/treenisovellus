/**
 * GitHub Gist -asiakas pilvisynkalle (#126). Data on yhdessä salaisessa gistissä, jota
 * käsitellään hienojakoisella tokenilla, jolla on vain Gists-oikeus. Pelkkä `fetch`:
 * api.github.com sallii selainkutsut (CORS), joten sama koodi toimii koneella ja puhelimessa.
 */

const API = "https://api.github.com";
/** Gistin tiedoston nimi. */
export const GIST_FILE = "treenisovellus-synkka.json";

export type SyncErrorKind = "token" | "gist" | "verkko" | "avain" | "muu";

/** Synkan virhe suomenkielisellä viestillä; `kind` kertoo, mitä käyttäjän pitää tehdä. */
export class SyncError extends Error {
  constructor(
    readonly kind: SyncErrorKind,
    message: string,
  ) {
    super(message);
  }
}

/** Lomake, joka luo tokenin valmiiksi täytettynä: vain Gists-oikeus, voimassa vuoden. */
export const TOKEN_URL =
  "https://github.com/settings/personal-access-tokens/new?name=Treenisovellus%20synkka&description=Treenisovelluksen%20pilvisynkka%20(kone%20ja%20puhelin)&expires_in=366&gists=write";

/** Gistin tiedoston sisältö: salattu dokumentti. */
interface Envelope {
  app: "treenisovellus";
  v: 1;
  data: string;
}

async function call(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(API + path, {
      ...init,
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  } catch {
    throw new SyncError("verkko", "Ei yhteyttä pilveen. Muutokset odottavat, ja synkka yritetään myöhemmin uudelleen.");
  }
  if (res.status === 401) throw new SyncError("token", "Pilvisynkka ei toimi: token on vanhentunut tai peruttu. Luo uusi token asetuksista.");
  if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0")
    throw new SyncError("verkko", "GitHubin pyyntöraja täyttyi. Synkka yritetään myöhemmin uudelleen.");
  if (res.status === 403) throw new SyncError("token", "Pilvisynkka ei toimi: tokenilla ei ole Gists-oikeutta. Luo uusi token asetuksista.");
  if (res.status === 404) throw new SyncError("gist", "Pilven tiedostoa ei löytynyt. Ota pilvisynkka uudelleen käyttöön asetuksista.");
  if (!res.ok) throw new SyncError("muu", `Pilvisynkka epäonnistui (GitHub ${res.status}).`);
  return res;
}

function envelope(data: string): string {
  const e: Envelope = { app: "treenisovellus", v: 1, data };
  return JSON.stringify(e);
}

/** Luo uuden salaisen gistin ja palauttaa sen tunnisteen. */
export async function createGist(token: string, data: string): Promise<string> {
  const res = await call(token, "/gists", {
    method: "POST",
    body: JSON.stringify({ description: "Treenisovelluksen pilvisynkka (salattu)", public: false, files: { [GIST_FILE]: { content: envelope(data) } } }),
  });
  const json = (await res.json()) as { id?: unknown };
  if (typeof json.id !== "string") throw new SyncError("muu", "Pilven tiedoston luonti epäonnistui.");
  return json.id;
}

/** Lukee gistin salatun datan. */
export async function readGist(token: string, id: string): Promise<string> {
  const res = await call(token, `/gists/${encodeURIComponent(id)}`);
  const json = (await res.json()) as { files?: Record<string, { content?: string; truncated?: boolean; raw_url?: string }> };
  const file = json.files?.[GIST_FILE];
  if (!file) throw new SyncError("gist", "Pilven tiedostoa ei löytynyt. Ota pilvisynkka uudelleen käyttöön asetuksista.");
  // Yli megatavun tiedosto tulee vain raakaosoitteesta; tavallisesti dokumentti on kymmeniä kilotavuja.
  const content = file.truncated && file.raw_url ? await (await fetch(file.raw_url, { cache: "no-store" })).text() : (file.content ?? "");
  try {
    const e = JSON.parse(content) as Partial<Envelope>;
    if (e.app !== "treenisovellus" || typeof e.data !== "string") throw new Error();
    return e.data;
  } catch {
    throw new SyncError("gist", "Pilven tiedosto ei ole tämän sovelluksen.");
  }
}

/** Kirjoittaa gistiin uuden salatun datan. */
export async function writeGist(token: string, id: string, data: string): Promise<void> {
  await call(token, `/gists/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ files: { [GIST_FILE]: { content: envelope(data) } } }) });
}
