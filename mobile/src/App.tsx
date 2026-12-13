import { useCallback, useEffect, useRef, useState } from "react";
import { ShareCodeError, codeFromText, decodeShoppingList } from "../../src/shopping/shareCode";
import { newOp, stockLabel, stockLevels, type StockOp } from "../../src/stock/stock";
import { mergeDocs } from "../../src/sync/doc";
import { parsePairing, type SyncConfig } from "../../src/sync/engine";
import { SyncError } from "../../src/sync/gist";
import { todayIso, weekStart } from "../../src/training/dates";
import LinkDialog, { type LinkAnswer } from "./LinkDialog";
import Scanner, { unlockBeep } from "./Scanner";
import StockView from "./StockView";
import WeekList from "./WeekList";
import { FOOD_BY_KEY, applyScan, isStoreCode, isValidEan, loadLinks, normalizeEan, saveLinks, type EanLink, type EanLinks } from "./barcode";
import { loadConfig, loadPending, loadShared, localDoc, saveConfig, savePending, saveShared, syncPhone, type SharedFromDesktop } from "./cloud";
import { weekLabel } from "./format";
import { loadStock, saveStock, shownItems, type StoredStock } from "./pantry";
import { defaultWeek, loadWeeks, mergeImport, pruneOld, saveWeeks, type StoredWeek, type Weeks } from "./store";

const HIDE_KEY = "ostoslista.piilotaKeratyt";
const TIP_KEY = "ostoslista.vinkkiNahty";
const MODE_KEY = "ostoslista.skannaustila";

type ScanMode = "kauppa" | "koti";
type View = "lista" | "varasto";

/** Onko sovellus avattu Koti-valikosta (eikä Safarin välilehdessä). */
function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

interface Toast {
  text: string;
  error?: boolean;
  /** Peru-nappi viimeiselle skannaukselle. */
  undo?: () => void;
}

interface SyncState {
  busy: boolean;
  at: string | null;
  error: string | null;
}

/** Skannattu tai kerran kirjattava pakkaus: opittu viivakoodi tai punnittu tuote. */
type Scanned = EanLink | { kind: "ruoka"; foodKey: string; grams: number; ean?: undefined };

/**
 * Puhelimen ostoslista (#105), listan tuonti (#106), viivakoodien skannaus kaupassa (#125),
 * pilvisynkka (#127) ja kotivarasto (#128).
 */
export default function App() {
  const currentWeek = weekStart(todayIso());
  const [weeks, setWeeks] = useState<Weeks>(() => pruneOld(loadWeeks(), currentWeek));
  const [selected, setSelected] = useState<string | null>(() => defaultWeek(weeks, currentWeek));
  const [view, setView] = useState<View>("lista");
  const [scanning, setScanning] = useState(false);
  const [mode, setModeState] = useState<ScanMode>(() => (localStorage.getItem(MODE_KEY) === "koti" ? "koti" : "kauppa"));
  const [hideChecked, setHideChecked] = useState(() => localStorage.getItem(HIDE_KEY) === "1");
  const [toast, setToast] = useState<Toast | null>(null);
  const [links, setLinks] = useState<EanLinks>(loadLinks);
  const [stock, setStock] = useState<StoredStock>(loadStock);
  const [shared, setShared] = useState<SharedFromDesktop>(loadShared);
  const [config, setConfig] = useState<SyncConfig | null>(loadConfig);
  const [pendingChanges, setPendingChanges] = useState(loadPending);
  const [sync, setSync] = useState<SyncState>({ busy: false, at: null, error: null });
  const [pending, setPending] = useState<{ ean: string; storeCode: boolean } | null>(null);
  const [showTip, setShowTip] = useState(() => !isStandalone() && localStorage.getItem(TIP_KEY) !== "1");

  const week = selected ? weeks[selected] : undefined;

  const update = useCallback((fn: (prev: Weeks) => Weeks) => {
    setWeeks((prev) => {
      const next = fn(prev);
      saveWeeks(next);
      return next;
    });
  }, []);

  /** Uusi muutos odottaa pilveen lähtöä. */
  const markChanged = useCallback(() => {
    setPendingChanges((n) => {
      savePending(n + 1);
      return n + 1;
    });
  }, []);

  const addOps = useCallback(
    (ops: StockOp[]) => {
      setStock((prev) => {
        const next = { ...prev, ops: [...prev.ops, ...ops] };
        saveStock(next);
        return next;
      });
      markChanged();
    },
    [markChanged],
  );

  // --- Pilvisynkka (#127) -------------------------------------------------------------

  // Synkka lukee uusimman tilan viittauksista, koska käyttäjä voi skannata synkan aikana.
  const latest = useRef({ stock, links, shared, pendingChanges });
  useEffect(() => {
    latest.current = { stock, links, shared, pendingChanges };
  }, [stock, links, shared, pendingChanges]);
  const syncing = useRef(false);

  const runSync = useCallback(async () => {
    if (!config || syncing.current) return;
    syncing.current = true;
    setSync((s) => ({ ...s, busy: true }));
    const sent = latest.current.pendingChanges;
    try {
      const res = await syncPhone(config, latest.current.stock, latest.current.links, latest.current.shared);
      // Yhdistetään vielä synkan aikana tehtyihin muutoksiin.
      const cur = latest.current;
      const merged = mergeDocs(localDoc(cur.stock, cur.links, cur.shared), localDoc(res.stock, res.links, res.shared));
      const nextStock = { ops: merged.ops, compactedBefore: merged.compactedBefore };
      const nextLinks = Object.fromEntries(merged.links.map((l) => [l.ean, l]));
      const nextShared = { lists: merged.lists, foods: merged.foods };
      setStock(nextStock);
      saveStock(nextStock);
      setLinks(nextLinks);
      saveLinks(nextLinks);
      setShared(nextShared);
      saveShared(nextShared);
      // Koneelta tulleet uudet viikkolistat: ruksit säilyvät, kuten QR-tuonnissa.
      update((prev) => {
        let next = prev;
        for (const [w, l] of Object.entries(merged.lists))
          if (!prev[w] || (prev[w].listAt ?? "") < l.updatedAt) next = { ...next, [w]: mergeImport(prev[w], l.list, l.updatedAt) };
        return next === prev ? prev : pruneOld(next, currentWeek);
      });
      setPendingChanges((n) => {
        const left = Math.max(0, n - sent);
        savePending(left);
        return left;
      });
      setSync({ busy: false, at: new Date().toISOString(), error: null });
    } catch (e) {
      setSync((s) => ({ ...s, busy: false, error: e instanceof SyncError ? e.message : "Pilvisynkka epäonnistui." }));
    } finally {
      syncing.current = false;
    }
  }, [config, update, currentWeek]);

  // Synkka avattaessa ja etualalle palatessa sekä 3 s muutoksen jälkeen.
  useEffect(() => {
    void runSync();
    const onVisible = () => document.visibilityState === "visible" && void runSync();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [runSync]);
  useEffect(() => {
    if (!pendingChanges) return;
    const t = window.setTimeout(() => void runSync(), 3000);
    return () => window.clearTimeout(t);
  }, [pendingChanges, runSync]);

  // Uusi viikkolista ilman valittua viikkoa: valitaan oletusviikko.
  useEffect(() => {
    if (!selected || !weeks[selected]) setSelected(defaultWeek(weeks, currentWeek));
  }, [weeks, selected, currentWeek]);

  const connect = useCallback((c: SyncConfig) => {
    saveConfig(c);
    setConfig(c);
    setScanning(false);
    setToast({ text: "Puhelin yhdistetty pilveen. Lista ja varasto synkronoituvat nyt koneen kanssa." });
  }, []);

  // --- Listan tuonti ------------------------------------------------------------------

  const importText = useCallback(
    async (text: string) => {
      const code = codeFromText(text);
      try {
        if (!code) throw new ShareCodeError("Koodi ei ole ostoslista.");
        const list = await decodeShoppingList(code);
        update((prev) => pruneOld({ ...prev, [list.week]: mergeImport(prev[list.week], list) }, currentWeek));
        setSelected(list.week);
        setScanning(false);
        setView("lista");
        setToast({ text: `Lista tuotu: ${list.items.length} tuotetta` });
      } catch (e) {
        setToast({ text: e instanceof ShareCodeError ? e.message : "Listan tuonti epäonnistui.", error: true });
      }
    },
    [update, currentWeek],
  );

  // Linkillä avattu sivu (esim. kameran kautta Safarissa): tuodaan lista tai yhteys ja
  // siivotaan osoite, ettei sama tuonti toistu sivua päivitettäessä.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#l=") && !hash.startsWith("#s=")) return;
    history.replaceState(null, "", window.location.pathname + window.location.search);
    const pairing = parsePairing(hash);
    if (pairing) connect(pairing);
    else void importText(hash);
  }, [importText, connect]);

  // --- Skannaus (#125, #128) ----------------------------------------------------------

  const nameOf = useCallback(
    (key: string) =>
      FOOD_BY_KEY.get(key)?.name ??
      shared.foods.find((f) => f.key === key)?.name ??
      Object.values(links).find((l) => l.kind === "ruoka" && l.foodKey === key)?.name ??
      key,
    [shared.foods, links],
  );

  const scanned = useCallback(
    (item: Scanned) => {
      if (mode === "koti") {
        if (item.kind === "oma") {
          setToast({ text: `${item.name}: oma tuote, ei varastoon`, error: true });
          return;
        }
        const op = newOp({ device: "puhelin", foodKey: item.foodKey, grams: item.grams, kind: "koti", ean: item.ean });
        addOps([op]);
        const level = (stockLevels(latest.current.stock.ops).get(item.foodKey) ?? 0) + item.grams;
        setToast({
          text: `${nameOf(item.foodKey)}: kotona ${stockLabel(FOOD_BY_KEY.get(item.foodKey) ?? {}, level)}`,
          undo: () => {
            addOps([newOp({ device: "puhelin", foodKey: item.foodKey, grams: 0, kind: "peru", ref: op.id })]);
            setToast({ text: "Skannaus peruttu" });
          },
        });
        return;
      }
      // Kaupassa: listan rivi saa edistymisen, ja ruoka menee varastoon ostettuna.
      const before = selected ? weeks[selected] : undefined;
      const op =
        item.kind === "ruoka" ? newOp({ device: "puhelin", foodKey: item.foodKey, grams: item.grams, kind: "osto", ref: selected ?? undefined, ean: item.ean }) : null;
      let message = item.kind === "ruoka" ? `${nameOf(item.foodKey)}: lisätty varastoon` : `${item.name} ei ole listalla`;
      let hit = false;
      if (selected && before) {
        const visible = { ...before, items: shownItems(before, latest.current.stock.ops).filter((i) => !i.atHome) };
        const result = applyScan(visible, item);
        if (result.hit) {
          hit = true;
          message = result.message;
          update((prev) => ({ ...prev, [selected]: { ...before, scanned: result.week.scanned, checked: result.week.checked } }));
        } else if (item.kind === "ruoka") message = `${nameOf(item.foodKey)} ei ole listalla, lisätty varastoon`;
      }
      if (op) addOps([op]);
      if (!hit && !op) {
        setToast({ text: message, error: true });
        return;
      }
      setToast({
        text: message,
        undo: () => {
          if (hit && selected && before) update((prev) => ({ ...prev, [selected]: before }));
          if (op) addOps([newOp({ device: "puhelin", foodKey: op.foodKey, grams: 0, kind: "peru", ref: op.id })]);
          setToast({ text: "Skannaus peruttu" });
        },
      });
    },
    [mode, addOps, nameOf, selected, weeks, update],
  );

  const handleCode = useCallback(
    (text: string) => {
      const t = text.trim();
      const pairing = parsePairing(t);
      if (pairing) {
        connect(pairing);
        return;
      }
      if (codeFromText(t) && !/^\d+$/.test(t)) {
        void importText(t);
        return;
      }
      if (!isValidEan(t)) {
        setToast({ text: "Koodia ei tunnistettu. Tarkista numero.", error: true });
        return;
      }
      const ean = normalizeEan(t);
      const link = links[ean];
      if (link) scanned(link);
      else setPending({ ean, storeCode: isStoreCode(ean) });
    },
    [importText, connect, links, scanned],
  );

  function answerLink(answer: LinkAnswer) {
    setPending(null);
    if (answer.save) {
      const next = { ...links, [answer.link.ean]: answer.link };
      setLinks(next);
      saveLinks(next);
      markChanged();
      scanned(answer.link);
    } else {
      scanned({ kind: "ruoka", foodKey: answer.foodKey, grams: answer.grams });
    }
  }

  function setStockLevel(foodKey: string, grams: number) {
    addOps([newOp({ device: "puhelin", foodKey, grams, kind: "asetus" })]);
    setToast({ text: grams === 0 ? `${nameOf(foodKey)} merkitty loppuneeksi` : `${nameOf(foodKey)}: määrä korjattu` });
  }

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.undo ? 5000 : 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  function setWeek(fn: (w: StoredWeek) => StoredWeek) {
    if (!selected) return;
    update((prev) => (prev[selected] ? { ...prev, [selected]: fn(prev[selected]) } : prev));
  }

  function setHide(v: boolean) {
    setHideChecked(v);
    localStorage.setItem(HIDE_KEY, v ? "1" : "0");
  }

  function setMode(m: ScanMode) {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
  }

  function disconnect() {
    if (!window.confirm("Poistetaanko pilviyhteys tästä puhelimesta? Varasto ja lista jäävät puhelimeen.")) return;
    saveConfig(null);
    setConfig(null);
    setSync({ busy: false, at: null, error: null });
  }

  const weekKeys = Object.keys(weeks).sort();
  const cloudLine = config ? cloudStatus(sync, pendingChanges) : null;

  return (
    <div className="app">
      <header className="top">
        <div className="title-row">
          <h1>{view === "varasto" && !scanning ? "Kotivarasto" : "Ostoslista"}</h1>
          <button
            className="btn primary"
            onClick={() => {
              unlockBeep();
              setScanning((s) => !s);
            }}
          >
            {scanning ? "Valmis" : "Skannaa"}
          </button>
        </div>
        {!scanning && (
          <div className="week-row">
            <div className="segmented" role="tablist" aria-label="Näkymä">
              <button role="tab" aria-selected={view === "lista"} onClick={() => setView("lista")}>
                Lista
              </button>
              <button role="tab" aria-selected={view === "varasto"} onClick={() => setView("varasto")}>
                Varasto
              </button>
            </div>
            {view === "lista" &&
              week &&
              (weekKeys.length > 1 ? (
                <select aria-label="Viikko" value={week.week} onChange={(e) => setSelected(e.target.value)}>
                  {weekKeys.map((w) => (
                    <option key={w} value={w}>
                      {weekLabel(w)}
                    </option>
                  ))}
                </select>
              ) : (
                <span>{weekLabel(week.week)}</span>
              ))}
          </div>
        )}
        {cloudLine && (
          <p className={`cloud-line${sync.error ? " error" : ""}`} role="status">
            {cloudLine}
          </p>
        )}
      </header>

      {showTip && (
        <div className="tip">
          <p>
            Lisää tämä Koti-valikkoon: <strong>Jaa → Lisää Koti-valikkoon</strong>. Silloin lista aukeaa omana sovelluksenaan myös ilman nettiä. Tuo lista sen
            jälkeen uudelleen sovelluksen Skannaa-napilla.
          </p>
          <button
            className="btn"
            onClick={() => {
              setShowTip(false);
              localStorage.setItem(TIP_KEY, "1");
            }}
          >
            Selvä
          </button>
        </div>
      )}

      <main>
        {scanning ? (
          <>
            <ScanView onCode={handleCode} paused={pending !== null} mode={mode} onMode={setMode} />
            {mode === "kauppa" && week && <WeekList week={week} ops={stock.ops} hideChecked={hideChecked} onHide={setHide} onChange={setWeek} compact />}
            {mode === "koti" && <StockView ops={stock.ops} nameOf={nameOf} onSet={setStockLevel} footer={null} />}
          </>
        ) : view === "varasto" ? (
          <StockView
            ops={stock.ops}
            nameOf={nameOf}
            onSet={setStockLevel}
            footer={
              config ? (
                <p className="muted small-print">
                  Pilvisynkka on käytössä: varasto ja viikkolistat synkronoituvat koneen kanssa.{" "}
                  <button className="btn link inline" onClick={disconnect}>
                    Poista yhteys
                  </button>
                </p>
              ) : (
                <p className="muted small-print">
                  Yhdistä puhelin pilveen, niin varasto näkyy myös koneella: koneen Asetukset → Puhelin ja pilvi → Yhdistä puhelin, ja skannaa koodi
                  Skannaa-napilla.
                </p>
              )
            }
          />
        ) : week ? (
          <WeekList week={week} ops={stock.ops} hideChecked={hideChecked} onHide={setHide} onChange={setWeek} />
        ) : (
          <p className="empty">
            Ei ostoslistaa. Avaa työpöytäsovelluksen <strong>Ruokavalio → Viikko → Vie puhelimeen</strong> ja skannaa koodi
            {config ? ", tai odota, että lista tulee pilven kautta." : "."}
          </p>
        )}
      </main>

      {pending && <LinkDialog ean={pending.ean} storeCode={pending.storeCode} week={week} onAnswer={answerLink} onCancel={() => setPending(null)} />}

      {toast && (
        <div className={`toast${toast.error ? " error" : ""}`} role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button className="toast-action" onClick={toast.undo}>
              Peru
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function cloudStatus(sync: SyncState, waiting: number): string {
  if (sync.error) return sync.error;
  if (sync.busy) return "Synkronoidaan…";
  if (waiting > 0) return `${waiting} ${waiting === 1 ? "muutos odottaa" : "muutosta odottaa"} pilveen lähtöä`;
  if (sync.at) return `Synkronoitu ${new Date(sync.at).toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" })}`;
  return "Pilvisynkka käytössä";
}

function ScanView({ onCode, paused, mode, onMode }: { onCode: (text: string) => void; paused: boolean; mode: ScanMode; onMode: (m: ScanMode) => void }) {
  const [pasted, setPasted] = useState("");
  return (
    <section className="scan-view">
      <div className="segmented mode" role="tablist" aria-label="Skannaustila">
        <button role="tab" aria-selected={mode === "kauppa"} onClick={() => onMode("kauppa")}>
          Kaupassa
        </button>
        <button role="tab" aria-selected={mode === "koti"} onClick={() => onMode("koti")}>
          Kotona
        </button>
      </div>
      <p className="muted">
        {mode === "kauppa"
          ? "Skannaa tuote, kun laitat sen koriin: listan rivi ruksitaan ja tuote menee varastoon."
          : "Skannaa kaapin tuotteet: jokainen skannaus lisää yhden pakkauksen varastoon, ja ostoslista lyhenee."}
      </p>
      <Scanner onCode={onCode} paused={paused} />
      <form
        className="paste"
        onSubmit={(e) => {
          e.preventDefault();
          onCode(pasted);
          setPasted("");
        }}
      >
        <label htmlFor="paste">Tai kirjoita viivakoodin numero tai liitä linkki</label>
        <div className="input-row">
          <input id="paste" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="6410… tai https://…#l=…" autoComplete="off" />
          <button className="btn" disabled={!pasted.trim()}>
            Tuo
          </button>
        </div>
      </form>
    </section>
  );
}
