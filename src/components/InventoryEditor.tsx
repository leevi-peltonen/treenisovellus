import { useState } from "react";
import { EQUIPMENT, EQUIPMENT_LABELS } from "../training/meta";
import { GYM_INVENTORY, HOME_INVENTORY, dumbbellWeights, type DumbbellSpec, type Inventory } from "../training/inventory";
import { fmtNum } from "../training/format";
import { NumInput } from "../views/training/shared";

const PRESETS: { id: string; label: string; inv: Inventory }[] = [
  { id: "koti", label: "Koti: käsipainot, 5 kg kahvakuula, kuminauha", inv: HOME_INVENTORY },
  { id: "sali", label: "Kuntosali", inv: GYM_INVENTORY },
  { id: "kehonpaino", label: "Pelkkä kehonpaino", inv: { ...HOME_INVENTORY, items: [] } },
];

const showList = (ns: number[]) => ns.map((n) => fmtNum(n, 2)).join(" ");
const parseList = (s: string) =>
  s
    .split(/[;\s]+/)
    .map((x) => Number(x.replace(",", ".")))
    .filter((n) => Number.isFinite(n) && n > 0);

/**
 * Tekstikenttä painolistalle ("5 8 12"); tallentuu kentästä poistuttaessa.
 * Käytä `key={showList(value)}`, jotta kenttä alustuu uudelleen, kun arvo muuttuu muualta.
 */
function ListInput({ value, onCommit, label }: { value: number[]; onCommit: (ns: number[]) => void; label: string }) {
  const [text, setText] = useState(showList(value));
  return (
    <input
      className="list-input"
      aria-label={label}
      value={text}
      placeholder="esim. 5 8 12"
      onChange={(e) => setText(e.target.value)}
      onBlur={() => onCommit(parseList(text))}
    />
  );
}

const summary = (ws: number[]) =>
  ws.length === 0 ? "ei painoja" : ws.length <= 12 ? `${showList(ws)} kg` : `${showList(ws.slice(0, 5))} … ${showList(ws.slice(-3))} kg (${ws.length} painoa)`;

/** Välinevaraston muokkaus (#37): mitä välineitä on ja mitkä painot niillä saa tehtyä. */
export default function InventoryEditor({ value, onChange }: { value: Inventory; onChange: (inv: Inventory) => void }) {
  const set = (patch: Partial<Inventory>) => onChange({ ...value, ...patch });
  const has = (e: string) => value.items.includes(e);
  const toggle = (e: string) => set({ items: has(e) ? value.items.filter((x) => x !== e) : [...value.items, e] });
  const d = value.dumbbell;
  const setD = (next: DumbbellSpec) => set({ dumbbell: next });
  const num = (n: number | null, fallback: number) => (n === null || n < 0 ? fallback : n);

  return (
    <div className="inventory">
      <div className="chips">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            className={p.inv.items.length === value.items.length && p.inv.items.every(has) ? "chip active" : "chip"}
            onClick={() => onChange(structuredClone(p.inv))}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="checks">
        {EQUIPMENT.map((e) => (
          <label key={e}>
            <input type="checkbox" checked={has(e)} onChange={() => toggle(e)} /> {EQUIPMENT_LABELS[e]}
          </label>
        ))}
      </div>

      {has("Käsipainot") && (
        <div className="inv-block">
          <h4>Säädettävät käsipainot</h4>
          <div className="segmented">
            <button className={d.kind === "valitsin" ? "active" : ""} onClick={() => setD({ kind: "valitsin", min: 2, max: 24, step: 2 })}>
              Valitsin / säätönuppi
            </button>
            <button
              className={d.kind === "levyt" ? "active" : ""}
              onClick={() => setD({ kind: "levyt", handleKg: 2, platePairs: [5, 5, 2.5, 2.5, 1.25, 1.25] })}
            >
              Levyt tangolla
            </button>
          </div>
          {d.kind === "valitsin" ? (
            <div className="row">
              <label>
                Pienin <NumInput value={d.min} commitOnBlur onCommit={(n) => setD({ ...d, min: num(n, d.min) })} label="Pienin paino" /> kg
              </label>
              <label>
                Suurin <NumInput value={d.max} commitOnBlur onCommit={(n) => setD({ ...d, max: num(n, d.max) })} label="Suurin paino" /> kg
              </label>
              <label>
                Askel <NumInput value={d.step} commitOnBlur onCommit={(n) => setD({ ...d, step: n && n > 0 ? n : d.step })} label="Säätöaskel" /> kg
              </label>
            </div>
          ) : (
            <div className="row">
              <label>
                Tangon paino{" "}
                <NumInput value={d.handleKg} commitOnBlur onCommit={(n) => setD({ ...d, handleKg: num(n, d.handleKg) })} label="Tangon paino" /> kg
              </label>
              <label>
                Levyt yhteen käsipainoon, pareittain{" "}
                <ListInput key={showList(d.platePairs)} value={d.platePairs} onCommit={(ns) => setD({ ...d, platePairs: ns })} label="Levyparit" /> kg
              </label>
            </div>
          )}
          <p className="hint-text">Painot per käsi: {summary(dumbbellWeights(d))}</p>
        </div>
      )}

      {has("Kahvakuula") && (
        <div className="inv-block">
          <h4>Kahvakuulat</h4>
          <label>
            Painot <ListInput key={showList(value.kettlebells)} value={value.kettlebells} onCommit={(ns) => set({ kettlebells: ns })} label="Kahvakuulien painot" /> kg
          </label>
          {value.kettlebells.length === 1 && (
            <p className="hint-text">Yksi kiinteä kuula: kahvakuulaliikkeissä progressio tehdään toistoilla ja sarjoilla.</p>
          )}
        </div>
      )}

      {has("Levytanko") && (
        <div className="inv-block">
          <h4>Levytanko</h4>
          <div className="row">
            <label>
              Tanko <NumInput value={value.barbell.min} commitOnBlur onCommit={(n) => set({ barbell: { ...value.barbell, min: num(n, 20) } })} label="Tangon paino" /> kg
            </label>
            <label>
              Suurin{" "}
              <NumInput value={value.barbell.max} commitOnBlur onCommit={(n) => set({ barbell: { ...value.barbell, max: num(n, value.barbell.max) } })} label="Suurin tankopaino" />{" "}
              kg
            </label>
            <label>
              Askel{" "}
              <NumInput
                value={value.barbell.step}
                commitOnBlur
                onCommit={(n) => set({ barbell: { ...value.barbell, step: n && n > 0 ? n : value.barbell.step } })}
                label="Tangon painoaskel"
              />{" "}
              kg
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
