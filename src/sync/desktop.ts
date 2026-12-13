/**
 * Koneen pilvisynkka (#127): synkkaa varaston, viivakoodit ja viikon ostoslistat puhelimen
 * kanssa salaisen gistin kautta. Yhteystiedot (gist, token, avain) ovat vain tämän koneen
 * `settings`-taulussa, eivät koskaan repossa.
 */
import { listCustomFoods } from "../diet/repo";
import type { SharedList } from "../shopping/shareCode";
import { addStockOps, listEanLinks, listStockOps, replaceStockOps, saveEanLinks } from "../stock/repo";
import { newOp, type StockOp } from "../stock/stock";
import { addDays, todayIso, weekStart } from "../training/dates";
import { getSetting, setSetting } from "../training/repo";
import { EMPTY_DOC, mergeDocs, type SyncDoc, type SyncedList } from "./doc";
import { setupSync, syncDoc, type SyncConfig } from "./engine";
import { SyncError, type SyncErrorKind } from "./gist";

const CONFIG_KEY = "sync.config";
const LISTS_KEY = "sync.lists";
const COMPACTED_KEY = "sync.compactedBefore";
const LAST_KEY = "sync.lastAt";

/** Säännöllisen synkan väli, kun sovellus on auki. */
const INTERVAL_MS = 5 * 60_000;
/** Muutoksen jälkeen odotetaan hetki, jotta peräkkäiset muutokset lähtevät yhdellä kertaa. */
const DEBOUNCE_MS = 3_000;

export interface SyncStatus {
  enabled: boolean;
  syncing: boolean;
  lastAt: string | null;
  error: string | null;
  errorKind: SyncErrorKind | null;
}

let status: SyncStatus = { enabled: false, syncing: false, lastAt: null, error: null, errorKind: null };
const listeners = new Set<(s: SyncStatus) => void>();

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  for (const l of listeners) l(status);
}

/** Kuuntelee synkan tilaa; palauttaa kuuntelun lopetuksen. */
export function onSyncStatus(listener: (s: SyncStatus) => void): () => void {
  listeners.add(listener);
  listener(status);
  return () => listeners.delete(listener);
}

const STOCK_CHANGED = "app:stock-changed";

/** Kertoo näkymille, että varasto muuttui (synkka toi muutoksia tai varastoa muutettiin). */
export function notifyStockChanged() {
  window.dispatchEvent(new Event(STOCK_CHANGED));
}

export function onStockChanged(handler: () => void): () => void {
  window.addEventListener(STOCK_CHANGED, handler);
  return () => window.removeEventListener(STOCK_CHANGED, handler);
}

export async function loadSyncConfig(): Promise<SyncConfig | null> {
  try {
    const raw = JSON.parse((await getSetting(CONFIG_KEY)) ?? "null") as Partial<SyncConfig> | null;
    return raw && typeof raw.gistId === "string" && typeof raw.token === "string" && typeof raw.key === "string" ? (raw as SyncConfig) : null;
  } catch {
    return null;
  }
}

async function loadLists(): Promise<Record<string, SyncedList>> {
  try {
    return (JSON.parse((await getSetting(LISTS_KEY)) ?? "{}") as Record<string, SyncedList>) ?? {};
  } catch {
    return {};
  }
}

/** Koneen oma kopio synkkadokumentista tietokannasta. */
async function localDoc(): Promise<SyncDoc> {
  const [ops, links, lists, compactedBefore, custom] = await Promise.all([
    listStockOps(),
    listEanLinks(),
    loadLists(),
    getSetting(COMPACTED_KEY),
    listCustomFoods(),
  ]);
  return { ...EMPTY_DOC, ops, links, lists, compactedBefore: compactedBefore || null, foods: custom.map((f) => ({ key: f.key, name: f.name })) };
}

/** Tallentaa yhdistetyn dokumentin koneen tietokantaan. */
async function applyDoc(doc: SyncDoc): Promise<void> {
  await replaceStockOps(doc.ops, doc.compactedBefore);
  await saveEanLinks(doc.links);
  await setSetting(LISTS_KEY, JSON.stringify(doc.lists));
  if (doc.compactedBefore) await setSetting(COMPACTED_KEY, doc.compactedBefore);
}

let running: Promise<void> | null = null;
let again = false;

/** Synkkaa heti. Jos synkka on jo käynnissä, uusi ajetaan sen perään. */
export async function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await syncOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function syncOnce(): Promise<void> {
  const config = await loadSyncConfig();
  setStatus({ enabled: !!config });
  if (!config) return;
  setStatus({ syncing: true });
  try {
    const before = await localDoc();
    const { doc } = await syncDoc(config, before);
    // Synkan aikana tehdyt muutokset säilyvät: yhdistetään nykytilaan ennen tallennusta.
    const now = await localDoc();
    const merged = mergeDocs(now, doc);
    await applyDoc(merged);
    if (merged.ops.length !== before.ops.length || merged.ops.some((o, i) => o.id !== before.ops[i]?.id)) notifyStockChanged();
    if (JSON.stringify(now) !== JSON.stringify(before)) again = true;
    const lastAt = new Date().toISOString();
    await setSetting(LAST_KEY, lastAt);
    setStatus({ syncing: false, lastAt, error: null, errorKind: null });
  } catch (e) {
    const err = e instanceof SyncError ? e : new SyncError("muu", e instanceof Error ? e.message : "Pilvisynkka epäonnistui.");
    setStatus({ syncing: false, error: err.message, errorKind: err.kind });
  }
}

let timer: number | undefined;

/** Pyytää synkkaa pienen viiveen jälkeen (muutos varastoon tai ostoslistaan). */
export function requestSync() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void syncNow(), DEBOUNCE_MS);
}

/** Käynnistää synkan: heti, ikkunan saadessa fokuksen ja viiden minuutin välein. */
export function startSync(): () => void {
  getSetting(LAST_KEY)
    .then((lastAt) => setStatus({ lastAt }))
    .catch(() => {});
  void syncNow();
  const onFocus = () => void syncNow();
  window.addEventListener("focus", onFocus);
  const interval = window.setInterval(() => void syncNow(), INTERVAL_MS);
  return () => {
    window.removeEventListener("focus", onFocus);
    window.clearInterval(interval);
  };
}

/** Ottaa synkan käyttöön tokenilla: luo salaisen gistin ja tallentaa yhteystiedot. */
export async function enableSync(token: string): Promise<SyncConfig> {
  const config = await setupSync(token, await localDoc());
  await setSetting(CONFIG_KEY, JSON.stringify(config));
  setStatus({ enabled: true, error: null, errorKind: null, lastAt: new Date().toISOString() });
  return config;
}

/** Poistaa synkan käytöstä tällä koneella. Gist ja koneen varasto säilyvät. */
export async function disableSync(): Promise<void> {
  await setSetting(CONFIG_KEY, "");
  setStatus({ enabled: false, error: null, errorKind: null });
}

/** Vaihtaa tokenin (esim. vanhentuneen tilalle) ja synkkaa. */
export async function replaceToken(token: string): Promise<void> {
  const config = await loadSyncConfig();
  if (!config) return;
  await setSetting(CONFIG_KEY, JSON.stringify({ ...config, token: token.trim() }));
  await syncNow();
}

/**
 * Tallentaa viikon ostoslistan puhelimelle, jos se muuttui. Yli neljä viikkoa vanhat
 * listat poistetaan samalla.
 */
export async function publishList(list: SharedList): Promise<void> {
  const lists = await loadLists();
  const cur = lists[list.week];
  if (cur && JSON.stringify(cur.list) === JSON.stringify(list)) return;
  const limit = addDays(weekStart(todayIso()), -28);
  const next: Record<string, SyncedList> = Object.fromEntries(Object.entries(lists).filter(([w]) => w >= limit));
  next[list.week] = { list, updatedAt: new Date().toISOString() };
  await setSetting(LISTS_KEY, JSON.stringify(next));
  requestSync();
}

/** Lisää varastotapahtumat koneelta ja synkkaa. */
export async function recordStock(ops: Omit<StockOp, "id" | "at" | "device">[]): Promise<StockOp[]> {
  const full = ops.map((o) => newOp({ ...o, device: "kone" }));
  if (full.length === 0) return full;
  await addStockOps(full);
  notifyStockChanged();
  requestSync();
  return full;
}
