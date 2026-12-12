import { useCallback, useEffect, useMemo, useState } from "react";
import { ShareCodeError, codeFromText, decodeShoppingList } from "../../src/shopping/shareCode";
import { todayIso, weekStart } from "../../src/training/dates";
import Scanner from "./Scanner";
import { weekLabel } from "./format";
import { addOwn, defaultWeek, itemKey, loadWeeks, mergeImport, ownKey, pruneOld, removeOwn, saveWeeks, toggle, type StoredWeek, type Weeks } from "./store";

const HIDE_KEY = "ostoslista.piilotaKeratyt";
const TIP_KEY = "ostoslista.vinkkiNahty";

/** Onko sovellus avattu Koti-valikosta (eikä Safarin välilehdessä). */
function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Puhelimen ostoslista (#105) ja listan tuonti (#106). */
export default function App() {
  const currentWeek = weekStart(todayIso());
  const [weeks, setWeeks] = useState<Weeks>(() => pruneOld(loadWeeks(), currentWeek));
  const [selected, setSelected] = useState<string | null>(() => defaultWeek(weeks, currentWeek));
  const [scanning, setScanning] = useState(false);
  const [hideChecked, setHideChecked] = useState(() => localStorage.getItem(HIDE_KEY) === "1");
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const [showTip, setShowTip] = useState(() => !isStandalone() && localStorage.getItem(TIP_KEY) !== "1");

  const week = selected ? weeks[selected] : undefined;

  const update = useCallback((fn: (prev: Weeks) => Weeks) => {
    setWeeks((prev) => {
      const next = fn(prev);
      saveWeeks(next);
      return next;
    });
  }, []);

  const importText = useCallback(
    async (text: string) => {
      const code = codeFromText(text);
      try {
        if (!code) throw new ShareCodeError("Koodi ei ole ostoslista.");
        const list = await decodeShoppingList(code);
        update((prev) => pruneOld({ ...prev, [list.week]: mergeImport(prev[list.week], list) }, currentWeek));
        setSelected(list.week);
        setScanning(false);
        setToast({ text: `Lista tuotu: ${list.items.length} tuotetta` });
      } catch (e) {
        setToast({ text: e instanceof ShareCodeError ? e.message : "Listan tuonti epäonnistui.", error: true });
      }
    },
    [update, currentWeek],
  );

  // Linkillä avattu sivu (esim. kameran kautta Safarissa): tuodaan lista ja siivotaan osoite,
  // ettei sama lista tule uudelleen sivua päivitettäessä.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#l=")) return;
    history.replaceState(null, "", window.location.pathname + window.location.search);
    void importText(hash);
  }, [importText]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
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

  const weekKeys = Object.keys(weeks).sort();

  return (
    <div className="app">
      <header className="top">
        <div className="title-row">
          <h1>Ostoslista</h1>
          <button className="btn primary" onClick={() => setScanning((s) => !s)}>
            {scanning ? "Peruuta" : "Skannaa"}
          </button>
        </div>
        {week && !scanning && (
          <div className="week-row">
            {weekKeys.length > 1 ? (
              <select aria-label="Viikko" value={week.week} onChange={(e) => setSelected(e.target.value)}>
                {weekKeys.map((w) => (
                  <option key={w} value={w}>
                    {weekLabel(w)}
                  </option>
                ))}
              </select>
            ) : (
              <span>{weekLabel(week.week)}</span>
            )}
          </div>
        )}
      </header>

      {showTip && (
        <div className="tip">
          <p>
            Lisää tämä Koti-valikkoon: <strong>Jaa → Lisää Koti-valikkoon</strong>. Silloin lista aukeaa omana sovelluksenaan myös
            ilman nettiä. Tuo lista sen jälkeen uudelleen sovelluksen Skannaa-napilla.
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
          <ScanView onText={importText} />
        ) : week ? (
          <WeekList week={week} hideChecked={hideChecked} onHide={setHide} onChange={setWeek} />
        ) : (
          <p className="empty">
            Ei ostoslistaa. Avaa työpöytäsovelluksen <strong>Ruokavalio → Viikko → Vie puhelimeen</strong> ja skannaa koodi.
          </p>
        )}
      </main>

      {toast && (
        <div className={`toast${toast.error ? " error" : ""}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}

function ScanView({ onText }: { onText: (text: string) => void }) {
  const [pasted, setPasted] = useState("");
  return (
    <section className="scan-view">
      <p className="muted">Osoita kameralla työpöytäsovelluksen QR-koodia.</p>
      <Scanner onCode={onText} />
      <form
        className="paste"
        onSubmit={(e) => {
          e.preventDefault();
          onText(pasted);
        }}
      >
        <label htmlFor="paste">Tai liitä linkki</label>
        <div className="input-row">
          <input id="paste" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="https://…#l=…" autoComplete="off" />
          <button className="btn" disabled={!pasted.trim()}>
            Tuo
          </button>
        </div>
      </form>
    </section>
  );
}

function WeekList({
  week,
  hideChecked,
  onHide,
  onChange,
}: {
  week: StoredWeek;
  hideChecked: boolean;
  onHide: (v: boolean) => void;
  onChange: (fn: (w: StoredWeek) => StoredWeek) => void;
}) {
  const [newItem, setNewItem] = useState("");
  const checked = useMemo(() => new Set(week.checked), [week.checked]);
  const total = week.items.length + week.own.length;
  const done = week.items.filter((i) => checked.has(itemKey(i))).length + week.own.filter((o) => checked.has(ownKey(o))).length;

  const groups = week.groups
    .map((name, g) => ({ name, rows: week.items.filter((i) => i.group === g).map((i) => ({ key: itemKey(i), name: i.name, amount: i.amount, ownId: null as string | null })) }))
    .concat([{ name: "Omat", rows: week.own.map((o) => ({ key: ownKey(o), name: o.name, amount: "", ownId: o.id as string | null })) }])
    .map((g) => ({ ...g, rows: hideChecked ? g.rows.filter((r) => !checked.has(r.key)) : g.rows }))
    .filter((g) => g.rows.length > 0);

  function addItem() {
    const name = newItem.trim();
    if (!name) return;
    onChange((w) => addOwn(w, name, Date.now().toString(36)));
    setNewItem("");
  }

  return (
    <section>
      <div className="progress-row">
        <span>
          {done} / {total} kerätty
        </span>
        <label className="switch">
          <input type="checkbox" checked={hideChecked} onChange={(e) => onHide(e.target.checked)} /> Piilota kerätyt
        </label>
      </div>
      <div className="progress" aria-hidden="true">
        <div style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>

      {total > 0 && done === total && <p className="all-done">Kaikki kerätty!</p>}

      {groups.map((g) => (
        <div key={g.name} className="group">
          <h2>{g.name}</h2>
          <ul>
            {g.rows.map((r) => (
              <li key={r.key} className={checked.has(r.key) ? "checked" : ""}>
                <button className="item" aria-pressed={checked.has(r.key)} onClick={() => onChange((w) => toggle(w, r.key))}>
                  <span className="box" aria-hidden="true" />
                  <span className="name">{r.name}</span>
                  {r.amount && <span className="amount">{r.amount}</span>}
                </button>
                {r.ownId && (
                  <button className="remove" aria-label={`Poista ${r.name}`} onClick={() => onChange((w) => removeOwn(w, r.ownId as string))}>
                    ×
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}

      <form
        className="add-own"
        onSubmit={(e) => {
          e.preventDefault();
          addItem();
        }}
      >
        <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Lisää oma tuote, esim. maito" aria-label="Lisää oma tuote" enterKeyHint="done" />
        <button className="btn" disabled={!newItem.trim()}>
          Lisää
        </button>
      </form>

      {week.checked.length > 0 && (
        <button
          className="btn link"
          onClick={() => {
            if (window.confirm("Tyhjennetäänkö kaikki ruksit tältä viikolta?")) onChange((w) => ({ ...w, checked: [] }));
          }}
        >
          Tyhjennä ruksit
        </button>
      )}
    </section>
  );
}
