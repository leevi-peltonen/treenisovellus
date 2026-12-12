import { useCallback, useEffect, useMemo, useState } from "react";
import { MIN_KCAL, bmiOf, calcTargets, cycleTargets, isComplete, suggestActivity, suggestGoal, type DietProfile, type Targets } from "../diet/calc";
import type { Food } from "../diet/foods";
import { allFoods, getDietProfile, trainingInfo } from "../diet/repo";
import { FILTER_KEY, NO_FILTER, parseFilter, type FoodFilter } from "../diet/filter";
import { CYCLE_KEY, closeAdapt, pendingAdapt, rejectAdapt, runAdaptive, type AdaptRecord } from "../diet/adapt";
import { isoWeekday, todayIso } from "../training/dates";
import { getActiveProgram, getSetting, listWorkouts } from "../training/repo";

/** Treenipäivät ruokavaliota varten: ohjelman viikonpäivät ja päivät, joille on kirjattu treeni. */
interface TrainingDays {
  weekdays: number[];
  startDate: string;
  done: Set<string>;
}
import { isTauri } from "../db";
import { fmtNum } from "../training/format";
import DietWizard from "./diet/DietWizard";
import TodayDiet from "./diet/TodayDiet";
import WeekPlan from "./diet/WeekPlan";
import WeightView from "./diet/WeightView";
import FoodsView from "./diet/FoodsView";
import TargetsView from "./diet/TargetsView";

const SUBTABS = [
  { id: "today", label: "Tänään" },
  { id: "week", label: "Viikko" },
  { id: "weight", label: "Paino" },
  { id: "foods", label: "Ruoat" },
  { id: "targets", label: "Tavoitteet" },
] as const;
type SubTab = (typeof SUBTABS)[number]["id"];

/** Ruokavalio-välilehti: laskuri, ateriasuunnitelma, päiväkirja ja painonseuranta. */
export default function DietView() {
  const [tab, setTab] = useState<SubTab>("today");
  const [profile, setProfile] = useState<DietProfile | null>(null);
  const [training, setTraining] = useState<Awaited<ReturnType<typeof trainingInfo>>>(null);
  const [foods, setFoods] = useState<Food[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adapt, setAdapt] = useState<AdaptRecord | null>(null);
  const [days, setDays] = useState<TrainingDays | null>(null);
  const [cycleOn, setCycleOn] = useState(true);
  const [hasProgram, setHasProgram] = useState(false);
  const [filter, setFilter] = useState<FoodFilter>(NO_FILTER);

  const reload = useCallback(async () => {
    try {
      const [loaded, t, f] = await Promise.all([getDietProfile(), trainingInfo(), allFoods()]);
      let p = loaded;
      // Mukautuva kaloritavoite (#52): tarkistus kahden viikon välein ruokavalion avautuessa.
      if (isComplete(p) && (await runAdaptive(p, todayIso()))) p = await getDietProfile();
      setAdapt(await pendingAdapt());
      // Treeni- ja lepopäivän tavoitteet (#53), oletuksena päällä
      const [program, workouts, cycle, rawFilter] = await Promise.all([getActiveProgram(), listWorkouts(), getSetting(CYCLE_KEY), getSetting(FILTER_KEY)]);
      setCycleOn(cycle !== "0");
      setFilter(parseFilter(rawFilter));
      setHasProgram(!!program);
      setDays(
        program && cycle !== "0" ? { weekdays: program.weekdays, startDate: program.startDate, done: new Set(workouts.map((w) => w.date)) } : null,
      );
      setProfile(p);
      setTraining(t);
      setFoods(f);
      setError(null);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const targets = useMemo(() => (profile && isComplete(profile) ? calcTargets(profile) : null), [profile]);
  const dayKind = useCallback(
    (date: string): "treeni" | "lepo" | null =>
      !days ? null : days.done.has(date) || (date >= days.startDate && days.weekdays.includes(isoWeekday(date))) ? "treeni" : "lepo",
    [days],
  );
  const targetsFor = useCallback(
    (date: string): Targets => {
      const kind = dayKind(date);
      if (!targets || !days || !kind || !profile?.sex) return targets!;
      return cycleTargets(targets, kind === "treeni", days.weekdays.length, MIN_KCAL[profile.sex]);
    },
    [targets, days, dayKind, profile?.sex],
  );
  const activityHint = training
    ? `Ehdotus treeniohjelmasi perusteella: ${training.daysPerWeek} treeniä viikossa. Lisää tasoa, jos työsi on liikkuvaa.`
    : null;

  if (error)
    return (
      <section>
        <h2>Ruokavalio</h2>
        <p className="error">{error}</p>
      </section>
    );
  if (!profile) return <p className="muted">Ladataan…</p>;

  if (!isComplete(profile) || !targets) {
    // Oletukset päätellään valmiiksi, jotta käyttäjän tarvitsee täyttää vain perustiedot.
    const bmi = profile.weightKg && profile.heightCm ? bmiOf(profile.weightKg, profile.heightCm) : null;
    const initial: DietProfile = {
      ...profile,
      activity: profile.activity ?? suggestActivity(training?.daysPerWeek ?? 3),
      goal: profile.goal ?? suggestGoal(training?.goal ?? null, bmi),
    };
    return <DietWizard initial={initial} activityHint={activityHint} filter={filter} onDone={reload} />;
  }

  return (
    <div className="diet">
      <nav className="subtabs" role="tablist">
        {SUBTABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === tab} className={t.id === tab ? "subtab active" : "subtab"} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
        <span className="subtabs-info muted">
          {(() => {
            // Otsikossa tämän päivän tavoite: treeni- ja lepopäivä voivat erota (#53)
            const t = targetsFor(todayIso());
            return `${dayKind(todayIso()) === "treeni" ? "Treenipäivä · " : dayKind(todayIso()) === "lepo" ? "Lepopäivä · " : ""}${fmtNum(t.kcal, 0)} kcal · P ${t.protein} g · H ${t.carbs} g · R ${t.fat} g`;
          })()}
        </span>
      </nav>
      {!isTauri() && <p className="dev-note">Selaintila: data tallentuu vain tämän selaimen muistiin.</p>}
      {adapt && (
        <div className="banner">
          <div>
            <strong>
              Kaloritavoite päivitetty: {fmtNum(adapt.from, 0)} → {fmtNum(adapt.to, 0)} kcal
            </strong>
            <div className="sub">
              Viimeisen 4 viikon aikana söit keskimäärin {fmtNum(adapt.intake, 0)} kcal ({adapt.loggedDays} kirjattua päivää) ja painosi muuttui{" "}
              {adapt.trend >= 0 ? "+" : "−"}
              {fmtNum(Math.abs(adapt.trend), 2)} kg/vk. Todellinen kulutuksesi on siis noin {fmtNum(adapt.tdee, 0)} kcal, ja tavoite laskettiin siitä.
              Seuraava tarkistus kahden viikon päästä.
            </div>
          </div>
          <div className="row">
            <button className="btn primary" onClick={() => closeAdapt(adapt).then(reload)}>
              Selvä
            </button>
            <button className="btn" onClick={() => rejectAdapt(adapt, profile).then(reload)}>
              Hylkää muutos
            </button>
          </div>
        </div>
      )}

      {tab === "today" && <TodayDiet profile={profile} targetsFor={targetsFor} dayKind={dayKind} foods={foods} filter={filter} />}
      {tab === "week" && <WeekPlan profile={profile} targetsFor={targetsFor} dayKind={dayKind} filter={filter} />}
      {tab === "weight" && <WeightView profile={profile} targets={targets} onProfileChanged={reload} />}
      {tab === "foods" && <FoodsView foods={foods} onChanged={reload} />}
      {tab === "targets" && <TargetsView profile={profile} activityHint={activityHint} cycling={cycleOn} hasProgram={hasProgram} filter={filter} onSaved={reload} />}
    </div>
  );
}
