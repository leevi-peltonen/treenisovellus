import { useCallback, useEffect, useMemo, useState } from "react";
import { isTauri } from "../db";
import { formatLong, todayIso } from "../training/dates";
import { getActiveProgram, listWorkouts, type Program, type ProgramDay, type WorkoutSummary } from "../training/repo";
import { nextPlanned, scheduleInputFor } from "../training/schedule";
import { buildDraft, createNextBlock, loadDraft, planDayFull, saveDraft, type DayPlan } from "../training/session";
import type { Readiness } from "../training/prefs";
import { listStretchSessions, STRETCH_CHANGED, type StretchSession } from "../stretching/repo";
import { CIRCUIT_CHANGED, listCircuitSessions, type CircuitSession } from "../circuit/repo";
import StretchTodayCard from "./stretching/StretchTodayCard";
import { trainingMuscleGroups } from "./stretching/hooks";
import WeeklyReviewCard from "./training/WeeklyReviewCard";
import CircuitCard from "./circuit/CircuitCard";
import { circuitSuggestionFor } from "./circuit/hooks";
import TrainingNotices from "./home/TrainingNotices";
import TrainingCard from "./home/TrainingCard";
import DietCard from "./home/DietCard";
import WeighInCard from "./home/WeighInCard";
import WeekCard from "./home/WeekCard";
import { useMediaQuery, WIDE } from "../useMediaQuery";

/** Välilehdet, joihin etusivulta voi siirtyä. */
export type HomeTarget = "program" | "diet" | "exercises" | "settings";

interface HomeData {
  program: Program | null;
  workouts: WorkoutSummary[];
  next: { date: string; dayIndex: number } | null;
  plan: DayPlan | null;
  stretches: StretchSession[];
  circuits: CircuitSession[];
}

async function load(): Promise<HomeData> {
  const today = todayIso();
  const [program, workouts, stretches, circuits] = await Promise.all([
    getActiveProgram(),
    listWorkouts(),
    listStretchSessions().catch(() => [] as StretchSession[]),
    listCircuitSessions().catch(() => [] as CircuitSession[]),
  ]);
  const next = program ? nextPlanned(scheduleInputFor(program, workouts, today)) : null;
  const day = program && next ? program.days[next.dayIndex] : (program?.days[0] ?? null);
  const plan = program && day ? await planDayFull(day, { program }) : null;
  return { program, workouts, next, plan, stretches, circuits };
}

/**
 * Tänään (#91, #109): sovelluksen koti. Päivän tekemiset siinä järjestyksessä kuin ne tehdään,
 * ja jokainen nappi tekee asian heti: treeni alkaa, ateria kirjautuu, paino tallentuu.
 */
export default function HomeView({ go }: { go: (tab: HomeTarget) => void }) {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft] = useState(() => loadDraft());
  const wide = useMediaQuery(WIDE);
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
  const muscleGroups = useMemo(
    () => (data ? trainingMuscleGroups(data.program, data.workouts, today, data.next?.dayIndex) : []),
    [data, today],
  );

  if (error)
    return (
      <section>
        <h2>Tänään</h2>
        <p className="error">{error}</p>
      </section>
    );
  if (!data) return <p className="muted">Ladataan…</p>;

  const { program, workouts, next, plan, stretches, circuits } = data;
  const doneToday = workouts.filter((w) => w.date === today);
  const isTrainingToday = next?.date === today;
  const day = program && next ? program.days[next.dayIndex] : (program?.days[0] ?? null);
  const circuitSuggestion = circuitSuggestionFor(program, workouts, circuits, today);
  // Kuntopiiri näkyy ehdotuksena tai lepopäivän vaihtoehtona, ei treenipäivänä.
  const showCircuit = !!program && (!!circuitSuggestion || (!isTrainingToday && doneToday.length === 0));
  const training = program ? doneToday.length > 0 || isTrainingToday : null;

  async function start(d: ProgramDay, budget: number | null, readiness: Readiness | null) {
    saveDraft(await buildDraft(program, d, budget, readiness));
    // Treeni-välilehti avaa tallennetun luonnoksen suoraan treenitilaan.
    go("program");
  }

  async function newBlock(levelUp: boolean) {
    if (!program) return;
    if (await createNextBlock(program, levelUp)) reload();
    else go("program");
  }

  const trainingCard = program ? (
    <TrainingCard
      program={program}
      workouts={workouts}
      day={day}
      nextDate={next?.date ?? null}
      plan={plan}
      draft={draft}
      warmupGroups={muscleGroups}
      onStart={start}
    />
  ) : (
    <section className="panel home-card">
      <h3>Treeni</h3>
      <p className="muted small">Ei vielä treeniohjelmaa. Sovellus tekee sen muutamasta vastauksesta.</p>
      <div className="row">
        <button className="btn primary" onClick={() => go("program")}>
          Tee treeniohjelma
        </button>
      </div>
    </section>
  );
  const stretchCard = (
    <StretchTodayCard
      isTrainingDay={isTrainingToday || doneToday.length > 0}
      trainedToday={doneToday.length > 0}
      muscleGroups={muscleGroups}
      hide={program && isTrainingToday && doneToday.length === 0 ? ["lammittely"] : []}
    />
  );
  const circuitCard = showCircuit && <CircuitCard level={program?.level ?? null} suggestion={circuitSuggestion} />;
  const dietCard = (
    <DietCard training={training} trainingDays={program?.weekdays.length ?? 0} onSetup={() => go("diet")} onOpenDay={() => go("diet")} />
  );
  // Leveällä näytöllä (#119) venyttely, punnitus ja viikko saavat oman kolmannen sarakkeen.
  const sideCards = (
    <>
      <WeighInCard />
      {program && <WeekCard program={program} workouts={workouts} circuits={circuits} stretches={stretches} deload={plan?.deload ?? null} />}
      {program && <WeeklyReviewCard program={program} workouts={workouts} />}
    </>
  );

  return (
    <div className="home">
      <h2 className="home-date">
        {formatLong(today)}
        {program && <span className="muted"> · {training ? "Treenipäivä" : "Lepopäivä"}</span>}
      </h2>
      {!isTauri() && <p className="dev-note">Selaintila: data tallentuu vain tämän selaimen muistiin.</p>}
      {program && (
        <TrainingNotices program={program} workouts={workouts} plan={plan} draft={draft} onResume={() => go("program")} onNewBlock={newBlock} onChanged={reload} />
      )}
      <div className={wide ? "home-cols three" : "home-cols"}>
        <div className="home-col">
          {trainingCard}
          {!wide && stretchCard}
          {circuitCard}
        </div>
        <div className="home-col">
          {dietCard}
          {!wide && sideCards}
        </div>
        {wide && (
          <div className="home-col">
            {stretchCard}
            {sideCards}
          </div>
        )}
      </div>
    </div>
  );
}
