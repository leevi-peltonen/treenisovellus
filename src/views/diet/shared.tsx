import { useEffect, useMemo, useRef, useState } from "react";
import {
  ACTIVITY_LEVELS,
  DIET_GOALS,
  DIET_STYLES,
  MEALS_PER_DAY,
  SEXES,
  SEX_LABELS,
  SLOTS,
  SLOT_LABELS,
  STYLE_LABELS,
  TEMPLATES,
  mealsPerDayOf,
  type DietProfile,
  type Slot,
  type Targets,
} from "../../diet/calc";
import { oneOf } from "../../parse";
import { macrosFor, searchFoods, type Food, type Macros } from "../../diet/foods";
import { addEntries, deleteEntries, type DiaryEntry, type NewEntry } from "../../diet/repo";
import { consumeMeals, restoreDeleted } from "../../stock/consume";
import { recipeAmountLabel, type PlannedMeal } from "../../diet/planner";
import { WEEKDAY_SHORT, isoWeekday } from "../../training/dates";
import { fmtNum } from "../../training/format";
import { NumInput } from "../training/shared";

export const fmtKcal = (n: number) => `${fmtNum(n, 0)} kcal`;
export const fmtG = (n: number) => `${fmtNum(n, 0)} g`;

/** Lyhyt makrorivi, esim. "520 kcal · P 42 g · H 55 g · R 12 g". */
export function MacroLine({ m, className = "sub" }: { m: Macros; className?: string }) {
  return (
    <span className={className}>
      {fmtKcal(m.kcal)} · P {fmtNum(m.protein, 0)} g · H {fmtNum(m.carbs, 0)} g · R {fmtNum(m.fat, 0)} g
    </span>
  );
}

function Bar({ label, value, target, unit }: { label: string; value: number; target: number; unit: string }) {
  const pct = target > 0 ? value / target : 0;
  const over = pct > 1.08;
  return (
    <div className={over ? "macro over" : "macro"}>
      <div className="macro-head">
        <span>{label}</span>
        <span>
          <strong>{fmtNum(value, 0)}</strong> / {fmtNum(target, 0)} {unit}
        </span>
      </div>
      <div className="bar-track" role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemax={Math.round(target)}>
        <div className="bar-fill" style={{ width: `${Math.min(100, pct * 100)}%` }} />
      </div>
    </div>
  );
}

/** Päivän edistymispalkit tavoitteeseen nähden. */
export function MacroBars({ eaten, targets }: { eaten: Macros; targets: Targets }) {
  const left = targets.kcal - eaten.kcal;
  return (
    <div className="macro-bars">
      <div className="kcal-left">
        <span className="big-num">{fmtNum(Math.abs(left), 0)}</span>
        <span>{left >= 0 ? "kcal jäljellä" : "kcal yli tavoitteen"}</span>
      </div>
      <Bar label="Energia" value={eaten.kcal} target={targets.kcal} unit="kcal" />
      <Bar label="Proteiini" value={eaten.protein} target={targets.protein} unit="g" />
      <Bar label="Hiilihydraatit" value={eaten.carbs} target={targets.carbs} unit="g" />
      <Bar label="Rasva" value={eaten.fat} target={targets.fat} unit="g" />
    </div>
  );
}

/** Laskurin vaiheet auki kirjoitettuna. */
export function TargetsBreakdown({ t }: { t: Targets }) {
  return (
    <table className="breakdown">
      <tbody>
        <tr>
          <td>Perusaineenvaihdunta</td>
          <td>{fmtKcal(t.bmr)}</td>
        </tr>
        <tr>
          <td>Kokonaiskulutus (aktiivisuus)</td>
          <td>{fmtKcal(t.tdee)}</td>
        </tr>
        <tr>
          <td>Tavoite</td>
          <td>{t.goalDelta === 0 ? "±0 kcal" : `${t.goalDelta > 0 ? "+" : "−"}${fmtNum(Math.abs(t.goalDelta), 0)} kcal`}</td>
        </tr>
        {t.adjust !== 0 && (
          <tr>
            <td>Korjaus painon kehityksen mukaan</td>
            <td>{`${t.adjust > 0 ? "+" : "−"}${fmtNum(Math.abs(t.adjust), 0)} kcal`}</td>
          </tr>
        )}
        <tr className="total">
          <td>Päivän tavoite</td>
          <td>{fmtKcal(t.kcal)}</td>
        </tr>
        <tr>
          <td>Proteiini ({fmtNum(t.proteinPerKg)} g/kg)</td>
          <td>{fmtG(t.protein)}</td>
        </tr>
        <tr>
          <td>Rasva ({fmtNum(Math.round((t.fat * 9 * 100) / t.kcal), 0)} % energiasta)</td>
          <td>{fmtG(t.fat)}</td>
        </tr>
        <tr>
          <td>Hiilihydraatit (loput)</td>
          <td>{fmtG(t.carbs)}</td>
        </tr>
        <tr>
          <td>Painon muutos</td>
          <td>{t.rate === 0 ? "pysyy ennallaan" : `${t.rate > 0 ? "+" : "−"}${fmtNum(Math.abs(t.rate), 2)} kg/viikko`}</td>
        </tr>
      </tbody>
      {t.minApplied && (
        <tfoot>
          <tr>
            <td colSpan={2} className="hint-text">
              Laskettu tavoite jäi turvallisen minimin alle, joten se nostettiin minimiin.
            </td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}

/** Profiilin kenttäryhmät; Asetuksissa ne näytetään eri ryhmissä. */
export type ProfilePart = "perustiedot" | "tavoite" | "aktiivisuus" | "ruokavalio";
const ALL_PARTS: ProfilePart[] = ["perustiedot", "tavoite", "aktiivisuus", "ruokavalio"];

/** Profiilin kentät: käytössä ohjatussa aloituksessa ja Asetuksissa. */
export function ProfileFields({
  p,
  onChange,
  activityHint,
  parts = ALL_PARTS,
}: {
  p: DietProfile;
  onChange: (p: DietProfile) => void;
  activityHint?: string | null;
  parts?: ProfilePart[];
}) {
  const set = <K extends keyof DietProfile>(k: K, v: DietProfile[K]) => onChange({ ...p, [k]: v });
  return (
    <>
      {parts.includes("perustiedot") && (
      <fieldset>
        <legend>Perustiedot</legend>
        <div className="row">
          <div className="segmented" role="group" aria-label="Sukupuoli">
            {SEXES.map((s) => (
              <button key={s} className={p.sex === s ? "active" : ""} onClick={() => set("sex", s)}>
                {SEX_LABELS[s]}
              </button>
            ))}
          </div>
          <label>
            Syntymävuosi <NumInput label="Syntymävuosi" value={p.birthYear} onCommit={(v) => set("birthYear", v ? Math.round(v) : null)} />
          </label>
          <label>
            Pituus <NumInput label="Pituus" value={p.heightCm} onCommit={(v) => set("heightCm", v)} /> cm
          </label>
          <label>
            Paino <NumInput label="Paino" value={p.weightKg} onCommit={(v) => set("weightKg", v)} /> kg
          </label>
        </div>
      </fieldset>
      )}

      {parts.includes("tavoite") && (
      <fieldset>
        <legend>Tavoite</legend>
        <p className="hint-text">Sama tavoite ohjaa myös treeniä: pudotuksessa apuliikkeitä on vähemmän ja painot pidetään, massakaudella apuliikkeitä on enemmän.</p>
        <div className="cards">
          {DIET_GOALS.map((g) => (
            <button key={g} className={p.goal === g ? "card-option active" : "card-option"} onClick={() => set("goal", g)}>
              <strong>{TEMPLATES[g].label}</strong>
              <span>{TEMPLATES[g].text}</span>
            </button>
          ))}
        </div>
      </fieldset>
      )}

      {parts.includes("aktiivisuus") && (
      <fieldset>
        <legend>Aktiivisuus</legend>
        <div className="activity-list">
          {ACTIVITY_LEVELS.map((a) => (
            <label key={a.factor} className={p.activity === a.factor ? "activity active" : "activity"}>
              <input type="radio" name="activity" checked={p.activity === a.factor} onChange={() => set("activity", a.factor)} />
              <strong>{a.label}</strong>
              <span className="sub">{a.text}</span>
            </label>
          ))}
        </div>
        {activityHint && <p className="hint-text">{activityHint}</p>}
      </fieldset>
      )}

      {parts.includes("ruokavalio") && (
      <fieldset>
        <legend>Ruokavalio ja ateriarytmi</legend>
        <div className="row">
          <div className="segmented" role="group" aria-label="Ruokavalio">
            {DIET_STYLES.map((s) => (
              <button key={s} className={p.style === s ? "active" : ""} onClick={() => set("style", s)}>
                {STYLE_LABELS[s]}
              </button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Aterioita päivässä">
            {MEALS_PER_DAY.map((n) => (
              <button key={n} className={mealsPerDayOf(p) === n ? "active" : ""} onClick={() => set("mealsPerDay", n)}>
                {n} ateriaa
              </button>
            ))}
          </div>
        </div>
      </fieldset>
      )}
    </>
  );
}

/** Ruoan lisäys päiväkirjaan: haku elintarvikkeista tai vapaa kirjaus. */
export function FoodPicker({
  foods,
  date,
  slot: initialSlot,
  onAdd,
  onClose,
}: {
  foods: Food[];
  date: string;
  slot: Slot;
  onAdd: (e: NewEntry) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"haku" | "vapaa">("haku");
  const [query, setQuery] = useState("");
  const [food, setFood] = useState<Food | null>(null);
  const [grams, setGrams] = useState<number | null>(null);
  const [slot, setSlot] = useState<Slot>(initialSlot);
  const [free, setFree] = useState({ name: "", kcal: null as number | null, protein: null as number | null, carbs: null as number | null, fat: null as number | null });
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    search.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const results = useMemo(() => searchFoods(foods, query).slice(0, 60), [foods, query]);
  const m = food && grams ? macrosFor(food, grams) : null;

  function choose(f: Food) {
    setFood(f);
    setGrams(f.portion?.g ?? 100);
  }

  function addFood() {
    if (!food || !grams || !m) return;
    onAdd({ date, slot, name: food.name, ...m, foodKey: food.key, grams, planMeal: null });
  }

  function addFree() {
    if (!free.name.trim() || free.kcal === null) return;
    onAdd({
      date,
      slot,
      name: free.name.trim(),
      kcal: free.kcal,
      protein: free.protein ?? 0,
      carbs: free.carbs ?? 0,
      fat: free.fat ?? 0,
      foodKey: null,
      grams: null,
      planMeal: null,
    });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal food-picker" onClick={(ev) => ev.stopPropagation()} role="dialog" aria-label="Lisää ruoka">
        <div className="modal-head">
          <h2>Lisää ruoka</h2>
          <button className="btn" onClick={onClose}>
            Sulje
          </button>
        </div>
        <div className="row">
          <div className="segmented">
            <button className={mode === "haku" ? "active" : ""} onClick={() => setMode("haku")}>
              Hae elintarvike
            </button>
            <button className={mode === "vapaa" ? "active" : ""} onClick={() => setMode("vapaa")}>
              Vapaa kirjaus
            </button>
          </div>
          <label>
            Ateria{" "}
            <select value={slot} onChange={(e) => setSlot(oneOf(SLOTS, e.target.value) ?? slot)}>
              {SLOTS.map((s) => (
                <option key={s} value={s}>
                  {SLOT_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {mode === "haku" ? (
          <div className="picker-grid">
            <div>
              <input ref={search} className="search" placeholder="Hae, esim. rahka" value={query} onChange={(e) => setQuery(e.target.value)} />
              <ul className="food-results">
                {results.map((f) => (
                  <li key={f.key}>
                    <button className={food?.key === f.key ? "item active" : "item"} onClick={() => choose(f)}>
                      <span className="item-name">
                        {f.name}
                        {f.custom && <span className="tag planned own">oma</span>}
                      </span>
                      <span className="item-meta">
                        {fmtNum(f.kcal, 0)} kcal · P {fmtNum(f.protein)} g / 100 g
                      </span>
                    </button>
                  </li>
                ))}
                {results.length === 0 && <li className="empty muted">Ei osumia. Lisää oma elintarvike Ruoat-välilehdellä tai käytä vapaata kirjausta.</li>}
              </ul>
            </div>
            <div className="picker-detail">
              {food ? (
                <>
                  <h3>{food.name}</h3>
                  <div className="row">
                    <label>
                      Määrä <NumInput label="Määrä grammoina" value={grams} onCommit={setGrams} /> g
                    </label>
                  </div>
                  <div className="chips">
                    {food.portion &&
                      [0.5, 1, 2].map((n) => (
                        <button key={n} className="chip" onClick={() => setGrams(Math.round(food.portion!.g * n))}>
                          {fmtNum(n)} {food.portion!.name} ({fmtNum(food.portion!.g * n, 0)} g)
                        </button>
                      ))}
                    <button className="chip" onClick={() => setGrams(100)}>
                      100 g
                    </button>
                  </div>
                  {m && <MacroLine m={m} className="picker-macros" />}
                  <div className="row">
                    <button className="btn primary" onClick={addFood} disabled={!m}>
                      Lisää päiväkirjaan
                    </button>
                  </div>
                </>
              ) : (
                <p className="muted">Valitse elintarvike listasta.</p>
              )}
            </div>
          </div>
        ) : (
          <div className="free-entry">
            <label>
              Nimi <input value={free.name} onChange={(e) => setFree({ ...free, name: e.target.value })} placeholder="esim. Ravintolalounas" />
            </label>
            <div className="row">
              <label>
                Energia <NumInput label="Energia" value={free.kcal} onCommit={(v) => setFree({ ...free, kcal: v })} /> kcal
              </label>
              <label>
                Proteiini <NumInput label="Proteiini" value={free.protein} onCommit={(v) => setFree({ ...free, protein: v })} /> g
              </label>
              <label>
                Hiilihydraatit <NumInput label="Hiilihydraatit" value={free.carbs} onCommit={(v) => setFree({ ...free, carbs: v })} /> g
              </label>
              <label>
                Rasva <NumInput label="Rasva" value={free.fat} onCommit={(v) => setFree({ ...free, fat: v })} /> g
              </label>
            </div>
            <button className="btn primary" onClick={addFree} disabled={!free.name.trim() || free.kcal === null}>
              Lisää
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Suunnitellun aterian rivit päiväkirjaan ("Söin tämän"). */
export const fromPlan = (date: string, m: PlannedMeal): NewEntry[] =>
  m.items.map((it) => ({
    date,
    slot: m.slot,
    name: it.food.name,
    kcal: it.kcal,
    protein: it.protein,
    carbs: it.carbs,
    fat: it.fat,
    foodKey: it.food.key,
    grams: it.grams,
    planMeal: m.meal.key,
  }));

/** Kirjaa suunnitelman ateriat syödyiksi ja vähentää niiden ainekset kotivarastosta (#130). */
export async function logPlanned(date: string, meals: PlannedMeal[]): Promise<void> {
  await addEntries(meals.flatMap((m) => fromPlan(date, m)));
  await consumeMeals(date, meals);
}

/** Poistaa kirjaukset ja palauttaa suunnitelman aterian ainekset varastoon, jos koko ateria poistui. */
export async function deleteLogged(entries: DiaryEntry[]): Promise<void> {
  await deleteEntries(entries.map((e) => e.id));
  await restoreDeleted(entries);
}

/**
 * Satsiruoan lyhyt kuvaus (#121): kokkauskerralla montako ateriaa satsi riittää, tähteellä
 * mistä se on peräisin. Muille aterioille null.
 */
export function batchNote(m: PlannedMeal, date: string): string | null {
  const b = m.batch;
  if (!b) return null;
  const what = b.multiplier > 1 ? `${b.multiplier} × ${b.label}` : b.label;
  if (b.cook) return `Kokkaa ${what}, riittää ${b.meals} ateriaksi${b.spare > 0 ? ` (+${b.spare} pakkaseen)` : ""}`;
  const when = b.cookDate === date ? "" : `${WEEKDAY_SHORT[isoWeekday(b.cookDate) - 1]} `;
  return `Tähde: ${when}${SLOT_LABELS[b.cookSlot].toLowerCase()} (${b.index}/${b.meals})`;
}

/** Kokkauskerran koko satsin ainekset ja oma osuus. */
export function BatchDetails({ m }: { m: PlannedMeal }) {
  const b = m.batch;
  if (!b?.cook) return null;
  return (
    <details className="batch-details">
      <summary>Koko satsin ainekset</summary>
      <ul className="plan-items">
        {b.pot.map((it) => (
          <li key={it.food.key}>
            <span>{it.food.name}</span>
            <span className="sub">{recipeAmountLabel(it.food, it.grams)}</span>
          </li>
        ))}
      </ul>
      <p className="hint-text">Oma annoksesi on noin {fmtNum(b.share * 100, 0)} % satsista. Tähteet tulevat suunnitelmaan seuraaville aterioille.</p>
    </details>
  );
}
