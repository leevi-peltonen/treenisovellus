const DB_URL = "sqlite:treeni.db";

/** Yhteinen rajapinta: Tauri-tietokanta tai selaimen testitietokanta. */
export interface Db {
  select<T>(sql: string, params?: unknown[]): Promise<T>;
  execute(sql: string, params?: unknown[]): Promise<{ rowsAffected: number; lastInsertId?: number }>;
}

let dbPromise: Promise<Db> | null = null;

/** Onko sovellus käynnissä Tauri-ikkunassa (eikä pelkässä selaimessa)? */
export const isTauri = () => "__TAURI_INTERNALS__" in window;

/**
 * Palauttaa jaetun tietokantayhteyden. Tauri-sovelluksessa migraatiot ajetaan Rust-puolella.
 * Selaimessa (`npm run dev`) käytetään sql.js-testitietokantaa, joka tallentuu selaimen muistiin.
 */
export function getDb(): Promise<Db> {
  dbPromise ??= isTauri()
    ? import("@tauri-apps/plugin-sql").then((m) => m.default.load(DB_URL) as Promise<Db>)
    : import("./devDb").then((m) => m.openDevDb());
  return dbPromise;
}

export async function countRows(table: string): Promise<number> {
  const db = await getDb();
  const rows = await db.select<{ n: number }[]>(`SELECT COUNT(*) AS n FROM ${table}`);
  return rows[0]?.n ?? 0;
}
