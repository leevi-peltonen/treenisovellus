import { useCallback, useEffect, useMemo, useState } from "react";
import { RHYTHMS, SLOTS, SLOT_LABELS, mealsPerDayOf, type CompleteProfile, type Slot, type Targets } from "../../diet/calc";
import { sumMacros, type Food } from "../../diet/foods";
import { mealByKey } from "../../diet/meals";
import { amountLabel, candidatesFor, planDay, type PlannedMeal } from "../../diet/planner";
import { swapLabels, type FoodFilter } from "../../diet/filter";
import type { Household } from "../../diet/household";
import { addEntries, deleteEntries, listDiary, planChoices, setPlanChoice, updateEntry, type DiaryEntry } from "../../diet/repo";
import { addDays, formatLong, todayIso, weekStart } from "../../training/dates";
import { fmtNum } from "../../training/format";
import { NumInput } from "../training/shared";
import { BatchDetails, FoodPicker, MacroBars, MacroLine, batchNote, fmtKcal, fromPlan } from "./shared";

/** Päiväkirjan rivi: grammojen tai ravintoarvojen muokkaus ja poisto. */
function EntryRow({ e, onSave, onDelete }: { e: DiaryEntry; onSave: (e: DiaryEntry) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(e.name);

  function setGrams(g: number | null) {
    if (!g || !e.grams || g === e.grams) return;
    // Ravintoarvot skaalataan tallennetuista arvoista, jolloin rivi toimii vaikka oma elintarvike olisi poistettu.
    const k = g / e.grams;
    onSave({ ...e, grams: g, kcal: e.kcal * k, protein: e.protein * k, carbs: e.carbs * k, fat: e.fat * k });
  }

  return (
    <li className="entry">
      <div className="entry-main">
        <span>{e.name}</span>
        {e.grams !== null ? (
          <span className="entry-grams">
            <NumInput label={`${e.name}, grammat`} value={Math.round(e.grams)} onCommit={setGrams} commitOnBlur /> g
          </span>
        ) : (
          <button className="link small" onClick={() => setEditing((v) => !v)}>
            {editing ? "Valmis" : "Muokkaa"}
          </button>
        )}
        <span className="sub entry-kcal">{fmtKcal(e.kcal)}</span>
        <button className="icon-btn" aria-label={`Poista ${e.name}`} title="Poista" onClick={onDelete}>
          ×
        </button>
      </div>
      {editing && (
        <div className="row small">
          <input aria-label="Nimi" value={name} onChange={(ev) => setName(ev.target.value)} onBlur={() => name.trim() && name !== e.name && onSave({ ...e, name: name.trim() })} />
          {(["kcal", "protein", "carbs", "fat"] as const).map((k) => (
            <label key={k}>
              {k === "kcal" ? "kcal" : k === "protein" ? "P" : k === "carbs" ? "H" : "R"}{" "}
              <NumInput label={k} value={Math.round(e[k])} commitOnBlur onCommit={(v) => onSave({ ...e, [k]: v ?? 0 })} />
            </label>
          ))}
        </div>
      )}
    </li>
  );
}

/** Päivä: päivän ateriasuunnitelma, kirjaukset ja edistyminen tavoitteeseen. Muut päivät nuolinapeilla. */
export default function TodayDiet({
  profile,
  targetsFor,
  dayKind,
  foods,
  filter,
  household,
  base,
}: {
  profile: CompleteProfile;
  targetsFor: (date: string) => Targets;
  dayKind: (date: string) => "treeni" | "lepo" | null;
  foods: Food[];
  filter: FoodFilter;
  household: Household;
  /** Perustavoite ilman treeni- ja lepopäivän vaihtelua, satsiruokien mitoitukseen. */
  base: Targets;
}) {
  const [date, setDate] = useState(todayIso());
  const targets = useMemo(() => targetsFor(date), [targetsFor, date]);
  const kind = dayKind(date);
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  // Satsiruoat tarvitsevat viikon valinnat maanantaista asti, koska tähde riippuu kokkauspäivästä.
  const [weekChoices, setWeekChoices] = useState<Map<string, Partial<Record<Slot, string>>>>(new Map());
  const [picker, setPicker] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [list, ch] = await Promise.all([listDiary(date), planChoices(weekStart(date), date)]);
      setEntries(list);
      setWeekChoices(ch);
      setError(null);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const plan = useMemo(
    () => planDay(date, targets, mealsPerDayOf(profile), profile.style, weekChoices.get(date) ?? {}, filter, { household, base, choices: weekChoices }),
    [date, targets, profile, weekChoices, filter, household, base],
  );
  const eaten = sumMacros(entries);
  const loggedPlanMeals = new Set(entries.filter((e) => e.planMeal).map((e) => `${e.slot}:${e.planMeal}`));
  const isLogged = (m: PlannedMeal) => loggedPlanMeals.has(`${m.slot}:${m.meal.key}`);
  const unlogged = plan.meals.filter((m) => !isLogged(m) && !entries.some((e) => e.slot === m.slot));

  const planSlots = plan.meals.map((m) => m.slot);
  const extraSlots = SLOTS.filter((s) => !planSlots.includes(s) && entries.some((e) => e.slot === s));
  const slots = [...planSlots, ...extraSlots].sort((a, b) => SLOTS.indexOf(a) - SLOTS.indexOf(b));
  const unslotted = entries.filter((e) => !e.slot);

  async function run(fn: () => Promise<void>) {
    try {
      await fn();
      await load();
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }

  const today = todayIso();
  const slotTarget = (s: Slot) => (RHYTHMS[mealsPerDayOf(profile)].find((r) => r.slot === s)?.share ?? 0) * targets.kcal;

  function renderEntries(list: DiaryEntry[]) {
    return (
      <ul className="entries">
        {list.map((e) => (
          <EntryRow key={e.id} e={e} onSave={(n) => run(() => updateEntry(n))} onDelete={() => run(() => deleteEntries([e.id]))} />
        ))}
      </ul>
    );
  }

  return (
    <div className="diet-day">
      <div className="day-nav">
        <button className="btn" aria-label="Edellinen päivä" onClick={() => setDate(addDays(date, -1))}>
          ‹
        </button>
        <h2>{date === today ? `Tänään, ${formatLong(date)}` : formatLong(date)}</h2>
        {kind && (
          <span className={`badge day-kind ${kind}`} title="Treenipäivänä enemmän hiilihydraatteja, lepopäivänä vähemmän">
            {kind === "treeni" ? "Treenipäivä" : "Lepopäivä"}
          </span>
        )}
        <button className="btn" aria-label="Seuraava päivä" onClick={() => setDate(addDays(date, 1))}>
          ›
        </button>
        {date !== today && (
          <button className="btn" onClick={() => setDate(today)}>
            Tänään
          </button>
        )}
      </div>
      {error && <p className="error">{error}</p>}

      <div className="diet-layout">
        <div className="slots">
          {slots.map((slot) => {
            const planned = plan.meals.find((m) => m.slot === slot);
            const slotEntries = entries.filter((e) => e.slot === slot);
            const groups = [...new Set(slotEntries.filter((e) => e.planMeal).map((e) => e.planMeal!))];
            const others = slotEntries.filter((e) => !e.planMeal);
            const slotKcal = sumMacros(slotEntries).kcal;
            return (
              <section key={slot} className="slot-card">
                <header>
                  <h3>{SLOT_LABELS[slot]}</h3>
                  <span className="sub">
                    {slotEntries.length ? `${fmtKcal(slotKcal)} / ` : "tavoite "}
                    {planned ? fmtKcal(slotTarget(slot)) : "–"}
                  </span>
                </header>

                {groups.map((key) => {
                  const ids = slotEntries.filter((e) => e.planMeal === key).map((e) => e.id);
                  return (
                    <div key={key} className="logged-meal">
                      <div className="row small">
                        <span className="done-note">✓ {mealByKey(key)?.name ?? "Suunnitelman ateria"}</span>
                        <button className="link small" onClick={() => run(() => deleteEntries(ids))}>
                          Peru
                        </button>
                      </div>
                      {renderEntries(slotEntries.filter((e) => e.planMeal === key))}
                    </div>
                  );
                })}

                {planned && !isLogged(planned) && (
                  <div className={slotEntries.length ? "planned-meal faded" : "planned-meal"}>
                    <div className="planned-head">
                      <span className="eyebrow">{slotEntries.length ? "Suunnitelmassa oli" : "Ehdotus"}</span>
                      <strong>{planned.meal.name}</strong>
                      {planned.batch && <span className="sub batch-note">{batchNote(planned, date)}</span>}
                      <MacroLine m={planned.totals} />
                      {planned.meal.swaps && (
                        <span className="sub swap-note" title="Ruokarajoitusten takia korvatut ruoat (Asetukset → Ruokavalio)">
                          Korvattu: {swapLabels(planned.meal).join(", ")}
                        </span>
                      )}
                    </div>
                    {planned.batch && <span className="sub">Oma annoksesi:</span>}
                    <ul className="plan-items">
                      {planned.items.map((it) => (
                        <li key={it.food.key}>
                          <span>{it.food.name}</span>
                          <span className="sub">{amountLabel(it.food, it.grams)}</span>
                        </li>
                      ))}
                    </ul>
                    <BatchDetails m={planned} />
                    <div className="row small">
                      <button className="btn primary" onClick={() => run(() => addEntries(fromPlan(date, planned)))}>
                        Söin tämän
                      </button>
                      <select
                        aria-label="Vaihda ateria"
                        value=""
                        onChange={(e) => e.target.value && run(() => setPlanChoice(date, slot, e.target.value))}
                      >
                        <option value="">Vaihda ateria…</option>
                        {candidatesFor(slot, profile.style, filter)
                          .filter((m) => m.key !== planned.meal.key)
                          .map((m) => (
                            <option key={m.key} value={m.key}>
                              {m.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                )}

                {others.length > 0 && renderEntries(others)}
                <button className="link add-food" onClick={() => setPicker(slot)}>
                  + Lisää ruoka
                </button>
              </section>
            );
          })}

          {unslotted.length > 0 && (
            <section className="slot-card">
              <header>
                <h3>Muut</h3>
                <span className="sub">{fmtKcal(sumMacros(unslotted).kcal)}</span>
              </header>
              {renderEntries(unslotted)}
            </section>
          )}
        </div>

        <aside className="day-summary">
          <MacroBars eaten={eaten} targets={targets} />
          {unlogged.length > 0 && (
            <button className="btn" onClick={() => run(() => addEntries(unlogged.flatMap((m) => fromPlan(date, m))))}>
              Kirjaa {unlogged.length === plan.meals.length ? "koko päivä" : "loput ateriat"} suunnitelman mukaan
            </button>
          )}
          <p className="hint-text">
            Suunnitelma: <MacroLine m={plan.totals} className="" />. Proteiinia {fmtNum(plan.totals.protein, 0)} / {targets.protein} g.
          </p>
        </aside>
      </div>

      {picker && (
        <FoodPicker
          foods={foods}
          date={date}
          slot={picker}
          onClose={() => setPicker(null)}
          onAdd={(e) => {
            setPicker(null);
            run(() => addEntries([e]));
          }}
        />
      )}
    </div>
  );
}
