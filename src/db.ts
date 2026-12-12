import Database from "@tauri-apps/plugin-sql";

const DB_URL = "sqlite:treeni.db";

let dbPromise: Promise<Database> | null = null;

/** Onko sovellus käynnissä Tauri-ikkunassa (eikä pelkässä selaimessa)? */
export const isTauri = () => "__TAURI_INTERNALS__" in window;

/** Palauttaa jaetun tietokantayhteyden. Migraatiot ajetaan Rust-puolella. */
export function getDb(): Promise<Database> {
  if (!isTauri()) {
    return Promise.reject(
      new Error("Tietokanta on käytettävissä vain Tauri-sovelluksessa (npm run tauri dev)."),
    );
  }
  dbPromise ??= Database.load(DB_URL);
  return dbPromise;
}

export async function countRows(table: string): Promise<number> {
  const db = await getDb();
  const rows = await db.select<{ n: number }[]>(`SELECT COUNT(*) AS n FROM ${table}`);
  return rows[0]?.n ?? 0;
}
