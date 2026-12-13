/**
 * Kotivaraston tallennus koneella (#127, #129): tapahtumat ja viivakoodit SQLite-tauluissa
 * `stock_ops` ja `ean_links` (migraatio 050).
 */
import { getDb } from "../db";
import { stockLevels, type Device, type EanLink, type StockKind, type StockOp } from "./stock";

type OpRow = { id: string; at: string; device: string; food_key: string; grams: number; kind: string; ref: string | null; ean: string | null };

const toOp = (r: OpRow): StockOp => ({
  id: r.id,
  at: r.at,
  device: r.device as Device,
  foodKey: r.food_key,
  grams: r.grams,
  kind: r.kind as StockKind,
  ...(r.ref ? { ref: r.ref } : {}),
  ...(r.ean ? { ean: r.ean } : {}),
});

/** Kaikki varaston tapahtumat aikajärjestyksessä. */
export async function listStockOps(): Promise<StockOp[]> {
  const rows = await (await getDb()).select<OpRow[]>("SELECT id, at, device, food_key, grams, kind, ref, ean FROM stock_ops ORDER BY at, id");
  return rows.map(toOp);
}

/** Lisää tapahtumat; jo olemassa oleva tunniste ohitetaan (synkka tuo samat uudelleen). */
export async function addStockOps(ops: StockOp[]): Promise<void> {
  const db = await getDb();
  for (const o of ops)
    await db.execute(
      `INSERT INTO stock_ops (id, at, device, food_key, grams, kind, ref, ean) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT(id) DO NOTHING`,
      [o.id, o.at, o.device, o.foodKey, o.grams, o.kind, o.ref ?? null, o.ean ?? null],
    );
}

/**
 * Korvaa tapahtumat synkan yhdistämillä. Tiivistyksessä vanhat tapahtumat korvautuvat
 * saldolla, joten rajaa vanhemmat poistetaan ja tiivistystapahtumat päivitetään.
 */
export async function replaceStockOps(ops: StockOp[], compactedBefore: string | null): Promise<void> {
  const db = await getDb();
  if (compactedBefore) await db.execute("DELETE FROM stock_ops WHERE at < $1", [compactedBefore]);
  await db.execute("DELETE FROM stock_ops WHERE id LIKE 'tiivistys:%'");
  await addStockOps(ops);
}

/** Saldot ruoittain syötävinä grammoina. */
export async function currentStock(): Promise<Map<string, number>> {
  return stockLevels(await listStockOps());
}

/** Kirjatun aterian varastotapahtumat (`ref`-kentän mukaan). */
export async function opsWithRef(ref: string): Promise<StockOp[]> {
  const rows = await (await getDb()).select<OpRow[]>("SELECT id, at, device, food_key, grams, kind, ref, ean FROM stock_ops WHERE ref = $1", [ref]);
  return rows.map(toOp);
}

export async function listEanLinks(): Promise<EanLink[]> {
  const rows = await (await getDb()).select<{ data: string }[]>("SELECT data FROM ean_links ORDER BY ean");
  return rows.flatMap((r) => {
    try {
      return [JSON.parse(r.data) as EanLink];
    } catch {
      return [];
    }
  });
}

/** Tallentaa viivakoodit; uudempi `updatedAt` voittaa. */
export async function saveEanLinks(links: EanLink[]): Promise<void> {
  const db = await getDb();
  for (const l of links)
    await db.execute(
      `INSERT INTO ean_links (ean, data, updated_at) VALUES ($1, $2, $3)
       ON CONFLICT(ean) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at WHERE excluded.updated_at > ean_links.updated_at`,
      [l.ean, JSON.stringify(l), l.updatedAt],
    );
}
