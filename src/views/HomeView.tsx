import { useCallback, useEffect, useState } from "react";
import { isTauri } from "../db";
import { formatLong, todayIso, weekStart } from "../training/dates";
import { getActiveProgram, getSetting, listWorkouts, type Program, type WorkoutSummary } from "../training/repo";
import { nextPlanned, scheduleInputFor } from "../training/schedule";
import { planDayFull } from "../training/session";
import { READINESS_LABEL } from "../training/prefs";
import { calcTargets, cycleTargets, isComplete, MIN_KCAL, type Targets } from "../diet/calc";
import { dailyTotals, getDietProfile } from "../diet/repo";
import { CYCLE_KEY } from "../diet/adapt";
import type { Macros } from "../diet/foods";
import { listStretchSessions, STRETCH_CHANGED, type StretchSession } from "../stretching/repo";
import { fmtNum } from "../training/format";
import StretchTodayCard from "./stretching/StretchTodayCard";
import { trainingMuscleGroups } from "./stretching/hooks";
import WeeklyReviewCard from "./training/WeeklyReviewCard";
import { CIRCUIT_CHANGED, listCircuitSessions, type CircuitSession } from "../circuit/repo";
import CircuitCard from "./circuit/CircuitCard";
import { circuitSuggestionFor } from "./circuit/hooks";

/** Välilehdet, joihin etusivulta voi siirtyä. */
export type HomeTarget = "program" | "diet" | "exercises" | "settings";

interface HomeData {
  program: Program | null;
  workouts: WorkoutSummary[];
  next: { date: string; dayIndex: number } | null;
  planSummary: { exercises: number; sets: number; minutes: number; posture: number } | null;
  diet: { targets: Targets; eaten: Macros; training: boolean | null } | null;
  stretches: StretchSession[];
  circuits: CircuitSession[];
}

async function load(): Promise<HomeData> {
  const today = todayIso();
  const [program, workouts, profile, stretches, circuits] = await Promise.all([
    getActiveProgram(),
    listWorkouts(),
    getDietProfile().catch(() => null),
    listStretchSessions().catch(() => [] as StretchSession[]),
    listCircuitSessions().catch(() => [] as CircuitSession[]),
  ]);
  const next = program ? nextPlanned(scheduleInputFor(program, workouts, today)) : null;
  const day = program && next ? program.days[next.dayIndex] : null;
  const plan = day ? await planDayFull(day, { program }) : null;
  let diet: HomeData["diet"] = null;
  if (profile && isComplete(profile)) {
    const [totals, cycle] = await Promise.all([dailyTotals(today, today), getSetting(CYCLE_KEY)]);
    const base = calcTargets(profile);
    // Treeni- ja lepopäivän tavoite (#53) samalla säännöllä kuin Ruokavalio-välilehdellä.
    const training = program && cycle !== "0" ? workouts.some((w) => w.date === today) || next?.date === today : null;
    const targets = training === null || !program ? base : cycleTargets(base, training, program.weekdays.length, MIN_KCAL[profile.sex]);
    diet = { targets, eaten: totals.get(today) ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 }, training };
  }
  return {
    program,
    workouts,
    next,
    planSummary: plan
      ? {
          exercises: plan.items.length,
          sets: plan.items.reduce((n, it) => n + it.sets, 0),
          minutes: plan.minutes,
          posture: plan.items.filter((it) => it.posture).length,
        }
      : null,
    diet,
    stretches,
    circuits,
  };
}

/**
 * Tänään-etusivu (#91): koko päivän tekeminen yhdellä silmäyksellä. Kortit vievät suoraan
 * oikeaan toimintoon; osat, joita ei ole otettu käyttöön, näyttävät aloitusohjeen.
 */
export default function HomeView({ go }: { go: (tab: HomeTarget) => void }) {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    load()
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(String((e as Error)?.message ?? e)));
  }, []);
  useEffect(() => {
    reload();
    window.addEventListener(STRETCH_CHANGED, reload);
    window.addEventListener(CIRCUIT_CHANGED, reload);
    return () => {
      window.removeEventListener(STRETCH_CHANGED, reload);
      window.removeEventListener(CIRCUIT_CHANGED, reload);
    };
  }, [reload]);

  const today = todayIso();
  if (error)
    return (
      <section>
        <h2>Tänään</h2>
        <p className="error">{error}</p>
      </section>
    );
  if (!data) return <p className="muted">Ladataan…</p>;

  const { program, workouts, next, planSummary, diet, stretches, circuits } = data;
  const doneToday = workouts.filter((w) => w.date === today);
  const isTrainingToday = next?.date === today;
  const day = program && next ? program.days[next.dayIndex] : null;
  const monday = weekStart(today);
  const weekWorkouts = new Set(workouts.filter((w) => w.date >= monday && w.date <= today).map((w) => w.date)).size;
  const weekCircuits = circuits.filter((c) => c.date >= monday && c.date <= today).length;
  const circuitSuggestion = circuitSuggestionFor(program, workouts, circuits, today);
  const weekStretches = stretches.filter((s) => s.date >= monday && s.date <= today && s.routineType !== "taukojumppa").length;
  const lastReadiness = workouts.find((w) => w.sleep !== null && w.energy !== null);

  return (
    <div className="home">
      <h2 className="home-date">{formatLong(today)}</h2>
      {!isTauri() && <p className="dev-note">Selaintila: data tallentuu vain tämän selaimen muistiin.</p>}
      <div className="home-grid">
        <section className="panel home-card">
          <h3>Treeni</h3>
          {!program ? (
            <>
              <p className="muted small">Ei vielä treeniohjelmaa. Sovellus tekee sen muutamasta vastauksesta.</p>
              <button className="btn primary" onClick={() => go("program")}>
                Tee treeniohjelma
              </button>
            </>
          ) : doneToday.length > 0 ? (
            <>
              <p>
                <strong>✓ Treenattu tänään</strong> {doneToday[0].dayName ? `(${doneToday[0].dayName})` : ""}
              </p>
              <p className="muted small">
                {next && next.date !== today ? `Seuraava treeni ${formatLong(next.date).toLowerCase()}.` : "Hyvää palautumista."}
              </p>
              <button className="btn" onClick={() => go("program")}>
                Katso treeni
              </button>
            </>
          ) : isTrainingToday && day ? (
            <>
              <p>
                <strong>{day.name}</strong>
              </p>
              {planSummary && (
                <p className="muted small">
                  {planSummary.exercises} liikettä · {planSummary.sets} sarjaa · noin {planSummary.minutes} min
                  {planSummary.posture > 0 ? ` · sis. ryhtiosion` : ""}
                </p>
              )}
              <button className="btn primary" onClick={() => go("program")}>
                Aloita treeni
              </button>
            </>
          ) : (
            <>
              <p>
                <strong>Lepopäivä</strong>
              </p>
              <p className="muted small">
                {next && day ? `Seuraavaksi ${day.name}, ${formatLong(next.date).toLowerCase()}.` : "Ohjelmassa ei ole tulevia treenejä."}
              </p>
              <button className="btn" onClick={() => go("program")}>
                Treenaa silti
              </button>
            </>
          )}
        </section>

        <section className="panel home-card">
          <h3>Ruoka</h3>
          {!diet ? (
            <>
              <p className="muted small">Ruokavalio ei ole vielä käytössä. Kalorit ja makrot lasketaan perustiedoistasi.</p>
              <button className="btn primary" onClick={() => go("diet")}>
                Ota ruokavalio käyttöön
              </button>
            </>
          ) : (
            <>
              <MacroLeft label="Kaloreita jäljellä" left={diet.targets.kcal - diet.eaten.kcal} unit="kcal" />
              <MacroLeft label="Proteiinia jäljellä" left={diet.targets.protein - diet.eaten.protein} unit="g" />
              <p className="muted small">
                {diet.training === true ? "Treenipäivän tavoite · " : diet.training === false ? "Lepopäivän tavoite · " : ""}
                {fmtNum(diet.eaten.kcal, 0)} / {fmtNum(diet.targets.kcal, 0)} kcal syöty
              </p>
              <button className="btn primary" onClick={() => go("diet")}>
                Kirjaa ateria
              </button>
            </>
          )}
        </section>

        <section className="panel home-card">
          <h3>Viikko</h3>
          <p>
            <strong>
              {weekWorkouts}/{program?.weekdays.length ?? 0}
            </strong>{" "}
            treeniä · {weekCircuits > 0 && (
              <>
                <strong>{weekCircuits}</strong> {weekCircuits === 1 ? "kuntopiiri" : "kuntopiiriä"} ·{" "}
              </>
            )}
            <strong>{weekStretches}</strong> venyttelyä
          </p>
          <p className="muted small">
            {lastReadiness
              ? `Viimeisin vire (${formatLong(lastReadiness.date).toLowerCase()}): uni ${READINESS_LABEL[lastReadiness.sleep!].toLowerCase()}, energia ${READINESS_LABEL[lastReadiness.energy!].toLowerCase()}.`
              : "Vire kysytään ennen treeniä, ja huonona päivänä treeni kevenee itsestään."}
          </p>
        </section>
      </div>

      <StretchTodayCard
        isTrainingDay={isTrainingToday || doneToday.length > 0}
        trainedToday={doneToday.length > 0}
        muscleGroups={trainingMuscleGroups(program, workouts, today, next?.dayIndex)}
      />
      {/* Kuntopiiri näkyy etusivulla vain ehdotuksena; muuten se löytyy Treeni → Tänään. */}
      {circuitSuggestion && <CircuitCard level={program?.level ?? null} suggestion={circuitSuggestion} />}
      {program && (
        <div style={{ marginTop: "1rem" }}>
          <WeeklyReviewCard program={program} workouts={workouts} />
        </div>
      )}
    </div>
  );
}

function MacroLeft({ label, left, unit }: { label: string; left: number; unit: string }) {
  const over = left < 0;
  return (
    <p className="home-macro">
      <span className="muted small">{label}</span>
      <strong className={over ? "over" : ""}>
        {over ? "+" : ""}
        {fmtNum(Math.abs(left), 0)} {unit}
        {over ? " yli" : ""}
      </strong>
    </p>
  );
}
