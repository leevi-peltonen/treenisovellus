import { useMemo, useState } from "react";
import type { StockOp } from "../../src/stock/stock";
import { progressLabel } from "./barcode";
import { HOME_GROUP, shownItems } from "./pantry";
import { addOwn, clearChecks, itemKey, ownKey, removeOwn, toggle, type StoredWeek } from "./store";

/**
 * Viikon ostoslista (#105). Kokonaan kotoa löytyvät (koneen "Kotona jo" -ryhmä ja kotona
 * skannatut, #128) ovat omana ryhmänään lopussa eivätkä kuulu kerättäviin.
 */
export default function WeekList({
  week,
  ops,
  hideChecked,
  onHide,
  onChange,
  compact = false,
}: {
  week: StoredWeek;
  ops: StockOp[];
  hideChecked: boolean;
  onHide: (v: boolean) => void;
  onChange: (fn: (w: StoredWeek) => StoredWeek) => void;
  /** Skannausnäkymän alla: ei omien tuotteiden lisäystä eikä ruksien tyhjennystä. */
  compact?: boolean;
}) {
  const [newItem, setNewItem] = useState("");
  const checked = useMemo(() => new Set(week.checked), [week.checked]);
  const items = useMemo(() => shownItems(week, ops), [week, ops]);
  const toBuy = items.filter((i) => !i.atHome);
  const atHome = items.filter((i) => i.atHome);
  const total = toBuy.length + week.own.length;
  const done = toBuy.filter((i) => checked.has(itemKey(i))).length + week.own.filter((o) => checked.has(ownKey(o))).length;

  const groups = week.groups
    .map((name, g) => ({
      name,
      rows: toBuy
        .filter((i) => i.group === g)
        .map((i) => ({
          key: itemKey(i),
          name: i.name,
          amount: i.homeNote ? `${i.amount} (${i.homeNote})` : i.amount,
          progress: checked.has(itemKey(i)) ? null : progressLabel(i, week.scanned?.[itemKey(i)] ?? 0),
          ownId: null as string | null,
        })),
    }))
    .filter((g) => g.name !== HOME_GROUP)
    .concat([{ name: "Omat", rows: week.own.map((o) => ({ key: ownKey(o), name: o.name, amount: "", progress: null, ownId: o.id as string | null })) }])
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
                  <span className="name">
                    {r.name}
                    {r.progress && <span className="scan-progress">{r.progress}</span>}
                  </span>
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

      {atHome.length > 0 && (
        <details className="group home-group">
          <summary>
            {HOME_GROUP} ({atHome.length})
          </summary>
          <ul>
            {atHome.map((i) => (
              <li key={itemKey(i)} className="home-row">
                <span className="name">{i.name}</span>
                <span className="amount">{i.homeNote ?? i.amount}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {!compact && (
        <form
          className="add-own"
          onSubmit={(e) => {
            e.preventDefault();
            addItem();
          }}
        >
          <input
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            placeholder="Lisää oma tuote, esim. maito"
            aria-label="Lisää oma tuote"
            enterKeyHint="done"
          />
          <button className="btn" disabled={!newItem.trim()}>
            Lisää
          </button>
        </form>
      )}

      {!compact && week.checked.length > 0 && (
        <button
          className="btn link"
          onClick={() => {
            if (window.confirm("Tyhjennetäänkö kaikki ruksit tältä viikolta?")) onChange(clearChecks);
          }}
        >
          Tyhjennä ruksit
        </button>
      )}
    </section>
  );
}
