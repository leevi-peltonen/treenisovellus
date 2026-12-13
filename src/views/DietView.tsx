import { useCallback, useEffect, useMemo, useState } from "react";
import { MIN_KCAL, bmiOf, calcTargets, cycleTargets, isComplete, suggestActivity, suggestGoal, type DietProfile, type Targets } from "../diet/calc";
import type { Food } from "../diet/foods";
import { allFoods, getDietProfile, trainingInfo } from "../diet/repo";
import { FILTER_KEY, NO_FILTER, parseFilter, type FoodFilter } from "../diet/filter";
import { DEFAULT_HOUSEHOLD, HOUSEHOLD_KEY, parseHousehold, type Household } from "../diet/household";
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
import FoodsView from "./diet/FoodsView";
import StockView from "./diet/StockView";
import { navigate } from "../nav";

const SUBTABS = [
  { id: "today", label: "Päivä" },
  { id: "week", label: "Viikko" },
  { id: "stock", label: "Varasto" },
  { id: "foods", label: "Ruoat" },
] as const;
type SubTab = (typeof SUBTABS)[number]["id"];

/** Ruokavalio-välilehti: päivän ateriat, viikon suunnitelma ja ostoslista, kotivarasto sekä ruoat. Paino on Seurannassa, tavoitteet Asetuksissa. */
export default function DietView() {
  const [tab, setTab] = useState<SubTab>("today");
  const [profile, setProfile] = useState<DietProfile | null>(null);
  const [training, setTraining] = useState<Awaited<ReturnType<typeof trainingInfo>>>(null);
  const [foods, setFoods] = useState<Food[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adapt, setAdapt] = useState<AdaptRecord | null>(null);
  const [days, setDays] = useState<TrainingDays | null>(null);
  const [filter, setFilter] = useState<FoodFilter>(NO_FILTER);
  const [household, setHousehold] = useState<Household>(DEFAULT_HOUSEHOLD);

  const reload = useCallback(async () => {
    try {
      const [loaded, t, f] = await Promise.all([getDietProfile(), trainingInfo(), allFoods()]);
      let p = loaded;
      // Mukautuva kaloritavoite (#52): tarkistus kahden viikon välein ruokavalion avautuessa.
      if (isComplete(p) && (await runAdaptive(p, todayIso()))) p = await getDietProfile();
      setAdapt(await pendingAdapt());
      // Treeni- ja lepopäivän tavoitteet (#53), oletuksena päällä
      const [program, workouts, cycle, rawFilter, rawHousehold] = await Promise.all([
        getActiveProgram(),
        listWorkouts(),
        getSetting(CYCLE_KEY),
        getSetting(FILTER_KEY),
        getSetting(HOUSEHOLD_KEY),
      ]);
      setFilter(parseFilter(rawFilter));
      setHousehold(parseHousehold(rawHousehold));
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
          <button className="link small to-settings" onClick={() => navigate("settings", "ruokavalio")}>
            Muuta tavoitteita
          </button>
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

      {tab === "today" && (
        <TodayDiet profile={profile} targetsFor={targetsFor} dayKind={dayKind} foods={foods} filter={filter} household={household} base={targets} />
      )}
      {tab === "week" && <WeekPlan profile={profile} targetsFor={targetsFor} dayKind={dayKind} filter={filter} household={household} base={targets} />}
      {tab === "stock" && <StockView foods={foods} />}
      {tab === "foods" && <FoodsView foods={foods} onChanged={reload} />}
    </div>
  );
}
