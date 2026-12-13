import { useEffect, useMemo, useState } from "react";
import { RHYTHMS, SLOT_LABELS, mealsPerDayOf, type CompleteProfile, type Slot, type Targets } from "../../diet/calc";
import { CATEGORY_LABELS, type FoodCategory, type Macros } from "../../diet/foods";
import { planDay, shoppingAmountLabel, shoppingList } from "../../diet/planner";
import { swapLabels, type FoodFilter } from "../../diet/filter";
import type { Household } from "../../diet/household";
import { dailyTotals, planChoices } from "../../diet/repo";
import { addDays, formatShort, todayIso, weekStart } from "../../training/dates";
import { fmtNum } from "../../training/format";
import { toSharedList } from "../../shopping/fromDiet";
import { batchNote, fmtKcal } from "./shared";
import { PhoneShareDialog } from "./PhoneShare";
import { currentStock } from "../../stock/repo";
import { stockLabel, subtractStock, type StockRow } from "../../stock/stock";
import { onStockChanged, publishList } from "../../sync/desktop";
import type { SharedList } from "../../shopping/shareCode";

/** Puhelimen ryhmä kokonaan kotoa löytyville (sama nimi kuin puhelimessa, `mobile/src/pantry.ts`). */
const HOME_GROUP = "Kotona jo";

/** Puhelimeen menevä lista: ostettavat ja lopuksi kotoa löytyvät määrällä 0 (#129). */
function withHome(list: SharedList, atHome: StockRow[]): SharedList {
  if (atHome.length === 0) return list;
  const group = list.groups.length;
  return {
    ...list,
    groups: [...list.groups, HOME_GROUP],
    items: [...list.items, ...atHome.map((x) => ({ name: x.food.name, amount: "kotona", group, foodKey: x.food.key, grams: 0 }))],
  };
}

/** Viikon ateriasuunnitelma ja siitä koottu ostoslista. */
export default function WeekPlan({
  profile,
  targetsFor,
  dayKind,
  filter,
  household,
  base,
}: {
  profile: CompleteProfile;
  targetsFor: (date: string) => Targets;
  dayKind: (date: string) => "treeni" | "lepo" | null;
  filter: FoodFilter;
  household: Household;
  /** Perustavoite ilman treeni- ja lepopäivän vaihtelua, satsiruokien mitoitukseen. */
  base: Targets;
}) {
  const today = todayIso();
  const [start, setStart] = useState(weekStart(today));
  const [choices, setChoices] = useState<Map<string, Partial<Record<Slot, string>>>>(new Map());
  const [eaten, setEaten] = useState<Map<string, Macros>>(new Map());
  const [onlyUpcoming, setOnlyUpcoming] = useState(true);
  const storageKey = `treeni.ostoslista.${start}`;
  const [checked, setChecked] = useState<string[]>([]);
  const [sharing, setSharing] = useState(false);
  const [useStock, setUseStock] = useState(true);
  const [stock, setStock] = useState<Map<string, number>>(new Map());

  useEffect(() => {
    const load = () =>
      currentStock()
        .then(setStock)
        .catch(() => {});
    load();
    return onStockChanged(load);
  }, []);

  const end = addDays(start, 6);
  useEffect(() => {
    Promise.all([planChoices(start, end), dailyTotals(start, end)])
      .then(([c, t]) => {
        setChoices(c);
        setEaten(t);
      })
      .catch(() => {});
    setChecked(JSON.parse(localStorage.getItem(storageKey) ?? "[]"));
  }, [start, end, storageKey]);

  const rhythm = RHYTHMS[mealsPerDayOf(profile)];
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(start, i)), [start]);
  const plans = useMemo(
    () => days.map((d) => planDay(d, targetsFor(d), mealsPerDayOf(profile), profile.style, choices.get(d) ?? {}, filter, { household, base, choices })),
    [days, targetsFor, profile, choices, filter, household, base],
  );
  const needed = useMemo(() => shoppingList(onlyUpcoming ? plans.filter((p) => p.date >= today) : plans), [plans, onlyUpcoming, today]);
  // Kotivarasto vähennetään listasta (#129); kokonaan kotoa löytyvät näytetään erikseen.
  const { buy: list, atHome } = useMemo(
    () => (useStock ? subtractStock(needed, stock) : { buy: needed.map((x) => ({ ...x, have: 0 })), atHome: [] }),
    [needed, stock, useStock],
  );
  const shared = useMemo(() => withHome(toSharedList(start, list), atHome), [start, list, atHome]);
  const byCategory = new Map<FoodCategory, typeof list>();
  for (const x of list) byCategory.set(x.food.category, [...(byCategory.get(x.food.category) ?? []), x]);

  // Kuluvan ja tulevien viikkojen lista pilveen puhelimelle (#127), kun se muuttuu.
  const current = start >= weekStart(today);
  useEffect(() => {
    if (current) publishList(shared).catch(() => {});
  }, [shared, current]);

  function toggle(key: string) {
    const next = checked.includes(key) ? checked.filter((k) => k !== key) : [...checked, key];
    setChecked(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  }

  return (
    <div className="week-plan">
      <div className="day-nav">
        <button className="btn" aria-label="Edellinen viikko" onClick={() => setStart(addDays(start, -7))}>
          ‹
        </button>
        <h2>
          Viikko {formatShort(start)}–{formatShort(end)}
        </h2>
        <button className="btn" aria-label="Seuraava viikko" onClick={() => setStart(addDays(start, 7))}>
          ›
        </button>
        {start !== weekStart(today) && (
          <button className="btn" onClick={() => setStart(weekStart(today))}>
            Tämä viikko
          </button>
        )}
      </div>

      <div className="panel">
        <table className="week-table">
          <thead>
            <tr>
              <th>Päivä</th>
              {rhythm.map((r) => (
                <th key={r.slot}>{SLOT_LABELS[r.slot]}</th>
              ))}
              <th className="num-col">Yhteensä</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((p) => {
              const e = eaten.get(p.date);
              return (
                <tr key={p.date} className={p.date === today ? "today" : p.date < today ? "past" : ""}>
                  <td className="day-col">
                    {formatShort(p.date)}
                    {dayKind(p.date) && <span className="sub">{dayKind(p.date) === "treeni" ? "treenipäivä" : "lepopäivä"}</span>}
                  </td>
                  {p.meals.map((m) => (
                    <td key={m.slot} className={m.batch ? (m.batch.cook ? "batch-cook" : "batch-leftover") : undefined}>
                      <span>{m.meal.name}</span>
                      {m.batch && <span className="sub batch-note">{batchNote(m, p.date)}</span>}
                      {m.meal.swaps && <span className="sub swap-note">{swapLabels(m.meal).join(", ")}</span>}
                      <span className="sub">{fmtKcal(m.totals.kcal)}</span>
                    </td>
                  ))}
                  <td className="num-col">
                    <span>{fmtKcal(p.totals.kcal)}</span>
                    <span className="sub">P {fmtNum(p.totals.protein, 0)} g</span>
                    {e && <span className="sub eaten">syöty {fmtKcal(e.kcal)}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="hint-text">
          Ateriaa voi vaihtaa Päivä-näkymässä tai Tänään-sivulla. Sovellus valitsee loput itse ja skaalaa annokset tavoitteeseesi.
          {household.batch !== "pois" &&
            ` Lämpimät ruoat kokataan satseina${household.members.length ? ` koko taloudelle (${household.members.length + 1} syöjää)` : ""}, ja tähteet täyttävät seuraavat ateriat.`}
        </p>
      </div>

      <div className="panel">
        <header className="row">
          <h3>Ostoslista</h3>
          <label className="small">
            <input type="checkbox" checked={onlyUpcoming} onChange={(e) => setOnlyUpcoming(e.target.checked)} /> Vain tulevat päivät
          </label>
          <label className="small">
            <input type="checkbox" checked={useStock} onChange={(e) => setUseStock(e.target.checked)} /> Vähennä kotivarasto
          </label>
          <button className="btn" onClick={() => window.print()}>
            Tulosta
          </button>
          <button className="btn" disabled={shared.items.length === 0} onClick={() => setSharing(true)}>
            Vie puhelimeen
          </button>
        </header>
        {sharing && <PhoneShareDialog list={shared} onClose={() => setSharing(false)} />}
        {household.members.length > 0 && household.batch !== "pois" && (
          <p className="hint-text">{household.batch === "molemmat" ? "Lounaat ja päivälliset" : "Päivälliset"} ovat listalla koko taloudelle, muut ateriat vain sinulle.</p>
        )}
        {list.length === 0 ? (
          <p className="muted">{needed.length === 0 ? "Viikon päivät ovat jo menneet." : "Kaikki löytyy kotoa."}</p>
        ) : (
          <div className="shopping">
            {[...byCategory.entries()].map(([cat, items]) => (
              <div key={cat} className="shopping-group">
                <h4>{CATEGORY_LABELS[cat]}</h4>
                <ul>
                  {items.map((x) => (
                    <li key={x.food.key} className={checked.includes(x.food.key) ? "checked" : ""}>
                      <label>
                        <input type="checkbox" checked={checked.includes(x.food.key)} onChange={() => toggle(x.food.key)} />
                        <span>{x.food.name}</span>
                        <span className="sub">
                          {shoppingAmountLabel(x.food, x.grams)}
                          {x.have > 0 && ` (kotona ${stockLabel(x.food, x.have)})`}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {atHome.length > 0 && (
          <details className="shopping-home">
            <summary>Kotona jo ({atHome.length})</summary>
            <ul>
              {atHome.map((x) => (
                <li key={x.food.key}>
                  <span>{x.food.name}</span> <span className="sub">{stockLabel(x.food, x.have)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
