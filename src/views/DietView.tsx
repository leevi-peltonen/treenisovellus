import { useCallback, useEffect, useMemo, useState } from "react";
import { bmiOf, calcTargets, isComplete, suggestActivity, suggestGoal, type DietProfile } from "../diet/calc";
import type { Food } from "../diet/foods";
import { allFoods, getDietProfile, trainingInfo } from "../diet/repo";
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
  const [training, setTraining] = useState<{ daysPerWeek: number; goal: string | null } | null>(null);
  const [foods, setFoods] = useState<Food[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [p, t, f] = await Promise.all([getDietProfile(), trainingInfo(), allFoods()]);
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
    return <DietWizard initial={initial} activityHint={activityHint} onDone={reload} />;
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
          {fmtNum(targets.kcal, 0)} kcal · P {targets.protein} g · H {targets.carbs} g · R {targets.fat} g
        </span>
      </nav>
      {!isTauri() && <p className="dev-note">Selaintila: data tallentuu vain tämän selaimen muistiin.</p>}

      {tab === "today" && <TodayDiet profile={profile} targets={targets} foods={foods} />}
      {tab === "week" && <WeekPlan profile={profile} targets={targets} />}
      {tab === "weight" && <WeightView profile={profile} targets={targets} onProfileChanged={reload} />}
      {tab === "foods" && <FoodsView foods={foods} onChanged={reload} />}
      {tab === "targets" && <TargetsView profile={profile} activityHint={activityHint} onSaved={reload} />}
    </div>
  );
}
