/**
 * Selaimen testitietokanta (sql.js). Käytössä vain, kun sovellusta ajetaan ilman Tauria
 * (`npm run dev`), jotta käyttöliittymää voi kokeilla selaimessa. Ajaa samat migraatiot kuin
 * Tauri-sovellus ja tallentaa tietokannan localStorageen.
 */
import initSqlJs, { type Database } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import type { Db } from "./db";

const STORAGE_KEY = "treeni.devdb";
const migrations = import.meta.glob("../src-tauri/migrations/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

function toBinding(params: unknown[] = []) {
  const out: Record<string, string | number | null> = {};
  params.forEach((p, i) => {
    out[`$${i + 1}`] = p === undefined ? null : typeof p === "boolean" ? (p ? 1 : 0) : (p as string | number | null);
  });
  return out;
}

function save(db: Database) {
  const bytes = db.export();
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  localStorage.setItem(STORAGE_KEY, btoa(bin));
}

export async function openDevDb(): Promise<Db> {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const stored = localStorage.getItem(STORAGE_KEY);
  const db = stored ? new SQL.Database(Uint8Array.from(atob(stored), (c) => c.charCodeAt(0))) : new SQL.Database();
  db.run("PRAGMA foreign_keys = ON");
  db.run("CREATE TABLE IF NOT EXISTS _migrations (version INTEGER PRIMARY KEY)");
  const done = new Set(db.exec("SELECT version FROM _migrations")[0]?.values.map((v) => Number(v[0])) ?? []);
  for (const [path, sql] of Object.entries(migrations).sort(([a], [b]) => a.localeCompare(b))) {
    const version = Number(/(\d+)_[^/]*\.sql$/.exec(path)?.[1]);
    if (done.has(version)) continue;
    db.exec(sql);
    db.run("INSERT INTO _migrations (version) VALUES (?)", [version]);
  }
  save(db);

  return {
    async select<T>(sql: string, params?: unknown[]) {
      const stmt = db.prepare(sql);
      stmt.bind(toBinding(params));
      const rows: Record<string, unknown>[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      stmt.free();
      return rows as T;
    },
    async execute(sql: string, params?: unknown[]) {
      db.run(sql, toBinding(params));
      const rowsAffected = db.getRowsModified();
      const lastInsertId = Number(db.exec("SELECT last_insert_rowid()")[0]?.values[0][0] ?? 0);
      save(db);
      return { rowsAffected, lastInsertId };
    },
  };
}
