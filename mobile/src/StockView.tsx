import { useMemo, useState, type ReactNode } from "react";
import { stockLabel, stockLevels, type StockOp } from "../../src/stock/stock";
import { FOOD_BY_KEY } from "./barcode";

/**
 * Kotivarasto puhelimessa (#128): saldot ruoittain, Loppui-nappi ja määrän korjaus. Lisäys
 * tehdään skannaamalla Kotona-tilassa.
 */
export default function StockView({
  ops,
  nameOf,
  onSet,
  footer,
}: {
  ops: StockOp[];
  nameOf: (foodKey: string) => string;
  /** Asettaa saldon (grammoina); 0 = loppui. */
  onSet: (foodKey: string, grams: number) => void;
  footer: ReactNode;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const rows = useMemo(
    () =>
      [...stockLevels(ops)]
        .map(([key, grams]) => ({ key, grams, name: nameOf(key), food: FOOD_BY_KEY.get(key) }))
        .sort((a, b) => a.name.localeCompare(b.name, "fi")),
    [ops, nameOf],
  );

  function startEdit(key: string, grams: number) {
    const pack = FOOD_BY_KEY.get(key)?.pack;
    setEditing(key);
    setValue(pack ? String(Math.round((grams / pack.g) * 10) / 10).replace(".", ",") : String(Math.round(grams)));
  }

  function saveEdit(key: string) {
    const n = Number(value.replace(",", "."));
    if (!Number.isFinite(n) || n < 0) return;
    const pack = FOOD_BY_KEY.get(key)?.pack;
    onSet(key, Math.round(pack ? n * pack.g : n));
    setEditing(null);
  }

  return (
    <section className="stock-view">
      {rows.length === 0 ? (
        <p className="empty">Varasto on tyhjä. Paina Skannaa, valitse Kotona ja skannaa kaapin tuotteet, niin ostoslista lyhenee.</p>
      ) : (
        <ul className="stock-list">
          {rows.map((r) => (
            <li key={r.key}>
              {editing === r.key ? (
                <form
                  className="stock-edit"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveEdit(r.key);
                  }}
                >
                  <span className="name">{r.name}</span>
                  <div className="input-row">
                    <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" aria-label="Määrä" autoFocus />
                    <span className="unit">{r.food?.pack ? `× ${r.food.pack.label}` : "g"}</span>
                    <button className="btn primary small">Tallenna</button>
                    <button type="button" className="btn small" onClick={() => setEditing(null)}>
                      Peruuta
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <button className="stock-row" onClick={() => startEdit(r.key, r.grams)} aria-label={`Muuta määrää: ${r.name}`}>
                    <span className="name">{r.name}</span>
                    <span className="amount">{stockLabel(r.food ?? {}, r.grams)}</span>
                  </button>
                  <button className="btn small" onClick={() => onSet(r.key, 0)}>
                    Loppui
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && <p className="muted small-print">Napauta tuotetta korjataksesi määrää.</p>}
      {footer}
    </section>
  );
}
