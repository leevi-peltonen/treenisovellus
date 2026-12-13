import { useCallback, useEffect, useState } from "react";
import { calcTargets, cycleTargets, isComplete, mealsPerDayOf, MIN_KCAL, SLOT_LABELS, type CompleteProfile, type Slot } from "../../diet/calc";
import { sumMacros } from "../../diet/foods";
import { candidatesFor, planDay, type PlannedMeal } from "../../diet/planner";
import { FILTER_KEY, parseFilter, type FoodFilter } from "../../diet/filter";
import { HOUSEHOLD_KEY, parseHousehold } from "../../diet/household";
import { CYCLE_KEY, closeAdapt, pendingAdapt, rejectAdapt, runAdaptive, type AdaptRecord } from "../../diet/adapt";
import { getDietProfile, listDiary, planChoices, setPlanChoice, type DiaryEntry } from "../../diet/repo";
import { getSetting } from "../../training/repo";
import { todayIso, weekStart } from "../../training/dates";
import { fmtNum } from "../../training/format";
import { batchNote, fmtKcal, logPlanned } from "../diet/shared";

interface DietData {
  profile: CompleteProfile;
  entries: DiaryEntry[];
  meals: PlannedMeal[];
  kcal: number;
  protein: number;
  filter: FoodFilter;
  adapt: AdaptRecord | null;
}

/**
 * Tänään-sivun ruokakortti: paljonko on jäljellä ja seuraava syömätön ateria, jonka voi
 * kirjata yhdellä painalluksella. Kaloritavoitteen tarkistus (#52) tehdään täälläkin.
 */
export default function DietCard({
  training,
  trainingDays,
  onSetup,
  onOpenDay,
}: {
  /** Treenipäivä (true), lepopäivä (false) tai ei treeniohjelmaa (null). */
  training: boolean | null;
  trainingDays: number;
  onSetup: () => void;
  onOpenDay: () => void;
}) {
  const today = todayIso();
  const [data, setData] = useState<DietData | null | "puuttuu">(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      let p = await getDietProfile();
      if (!isComplete(p)) return setData("puuttuu");
      if (await runAdaptive(p, today)) p = await getDietProfile();
      if (!isComplete(p)) return setData("puuttuu");
      const [entries, choices, rawFilter, cycle, adapt, rawHousehold] = await Promise.all([
        listDiary(today),
        // Satsiruoan tähde riippuu viikon aiemmista valinnoista.
        planChoices(weekStart(today), today),
        getSetting(FILTER_KEY),
        getSetting(CYCLE_KEY),
        pendingAdapt(),
        getSetting(HOUSEHOLD_KEY),
      ]);
      const base = calcTargets(p);
      // Treeni- ja lepopäivän tavoite (#53) samalla säännöllä kuin Ruokavalio-välilehdellä.
      const t = training === null || cycle === "0" ? base : cycleTargets(base, training, trainingDays, MIN_KCAL[p.sex]);
      const filter = parseFilter(rawFilter);
      const plan = planDay(today, t, mealsPerDayOf(p), p.style, choices.get(today) ?? {}, filter, { household: parseHousehold(rawHousehold), base, choices });
      setData({ profile: p, entries, meals: plan.meals, kcal: t.kcal, protein: t.protein, filter, adapt });
      setError(null);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }, [today, training, trainingDays]);

  useEffect(() => {
    load();
  }, [load]);

  const run = (p: Promise<unknown>) => p.then(load).catch((e) => setError(String(e?.message ?? e)));

  if (error)
    return (
      <section className="panel home-card">
        <h3>Ruoka</h3>
        <p className="error">{error}</p>
      </section>
    );
  if (data === null) return <section className="panel home-card"><h3>Ruoka</h3><p className="muted">Ladataan…</p></section>;
  if (data === "puuttuu")
    return (
      <section className="panel home-card">
        <h3>Ruoka</h3>
        <p className="muted small">Ruokavalio ei ole vielä käytössä. Kalorit ja makrot lasketaan perustiedoistasi.</p>
        <div className="row">
          <button className="btn primary" onClick={onSetup}>
            Ota ruokavalio käyttöön
          </button>
        </div>
      </section>
    );

  const eaten = sumMacros(data.entries);
  const kcalLeft = data.kcal - eaten.kcal;
  const proteinLeft = data.protein - eaten.protein;
  const logged = new Set(data.entries.map((e) => e.slot));
  const next = data.meals.find((m) => !logged.has(m.slot));

  return (
    <section className="panel home-card diet-card">
      <h3>Ruoka</h3>
      {data.adapt && (
        <div className="home-notice">
          <span>
            Kaloritavoite päivittyi: {fmtNum(data.adapt.from, 0)} → {fmtNum(data.adapt.to, 0)} kcal, koska todellinen kulutuksesi on noin{" "}
            {fmtNum(data.adapt.tdee, 0)} kcal.
          </span>
          <div className="row">
            <button className="btn small primary" onClick={() => run(closeAdapt(data.adapt!))}>
              Selvä
            </button>
            <button className="btn small" onClick={() => run(rejectAdapt(data.adapt!, data.profile))}>
              Hylkää
            </button>
          </div>
        </div>
      )}
      <p className="home-left">
        <strong className={kcalLeft < 0 ? "over" : ""}>{fmtNum(Math.abs(kcalLeft), 0)}</strong>{" "}
        {/* Osat rivittyvät kokonaisina, ettei "jäljellä" jää kapeassa ikkunassa yksin riville. */}
        <span className="muted nowrap">kcal {kcalLeft < 0 ? "yli" : "jäljellä"} ·</span>{" "}
        <span className="muted nowrap">proteiinia {proteinLeft > 0 ? `${fmtNum(proteinLeft, 0)} g jäljellä` : "tavoite täynnä"}</span>
      </p>
      <p className="muted small">
        {training === true ? "Treenipäivän tavoite" : training === false ? "Lepopäivän tavoite" : "Päivän tavoite"} {fmtKcal(data.kcal)} · syöty{" "}
        {fmtKcal(eaten.kcal)}
      </p>
      {next ? (
        <div className="home-meal">
          <span className="eyebrow">Seuraavaksi · {SLOT_LABELS[next.slot]}</span>
          <strong>{next.meal.name}</strong>
          {next.batch && <span className="muted small">{batchNote(next, today)}</span>}
          <span className="muted small">
            {fmtKcal(next.totals.kcal)} · P {fmtNum(next.totals.protein, 0)} g
          </span>
          <div className="row small">
            <button className="btn primary" onClick={() => run(logPlanned(today, [next]))}>
              Söin tämän
            </button>
            <MealSwap slot={next.slot} current={next.meal.key} profile={data.profile} filter={data.filter} onPick={(key) => run(setPlanChoice(today, next.slot, key))} />
          </div>
        </div>
      ) : (
        <p className="done-note">✓ Päivän ateriat kirjattu.</p>
      )}
      <div className="row">
        <button className="btn" onClick={onOpenDay}>
          Kaikki päivän ateriat →
        </button>
      </div>
    </section>
  );
}

function MealSwap({
  slot,
  current,
  profile,
  filter,
  onPick,
}: {
  slot: Slot;
  current: string;
  profile: CompleteProfile;
  filter: FoodFilter;
  onPick: (key: string) => void;
}) {
  return (
    <select aria-label="Vaihda ateria" value="" onChange={(e) => e.target.value && onPick(e.target.value)}>
      <option value="">Vaihda…</option>
      {candidatesFor(slot, profile.style, filter)
        .filter((m) => m.key !== current)
        .map((m) => (
          <option key={m.key} value={m.key}>
            {m.name}
          </option>
        ))}
    </select>
  );
}
