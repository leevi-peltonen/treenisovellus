import { useCallback, useEffect, useState } from "react";
import { getActiveProgram, getProgram, listPrograms, listWorkouts } from "../training/repo";
import type { Program, ProgramDay, ProgramSummary, WorkoutSummary } from "../training/repo";
import { buildDraft, getBodyGoal, loadDraft, type WorkoutDraft } from "../training/session";
import { BODY_GOAL_LABEL } from "../training/adjust";
import type { Readiness } from "../training/prefs";
import { isTauri } from "../db";
import Wizard from "./training/Wizard";
import CalendarView from "./training/CalendarView";
import ProgramEditor from "./training/ProgramEditor";
import WorkoutSession from "./training/WorkoutSession";
import HistoryView from "./training/HistoryView";
import ProgressView from "./training/ProgressView";
import StretchingView from "./stretching/StretchingView";
import { navigate } from "../nav";

const SUBTABS = [
  { id: "calendar", label: "Kalenteri" },
  { id: "program", label: "Ohjelma" },
  { id: "history", label: "Historia" },
  { id: "progress", label: "Edistyminen" },
  { id: "stretching", label: "Venyttely" },
] as const;
type SubTab = (typeof SUBTABS)[number]["id"];

/** Treeni-välilehti: ohjelma, kalenteri, kirjaus, historia ja edistyminen. Päivän treeni aloitetaan Tänään-sivulta. */
export default function ProgramView() {
  const [tab, setTab] = useState<SubTab>("calendar");
  const [program, setProgram] = useState<Program | null>(null);
  const [viewedId, setViewedId] = useState<number | null>(null);
  const [viewed, setViewed] = useState<Program | null>(null);
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutSummary[]>([]);
  const [draft, setDraft] = useState<WorkoutDraft | null>(() => loadDraft());
  const [inSession, setInSession] = useState(() => loadDraft() !== null);
  const [wizard, setWizard] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [bodyGoal, setBodyGoal] = useState<"pudotus" | "yllapito" | "massa" | null>(null);

  const reload = useCallback(async () => {
    try {
      const [active, list, ws, goal] = await Promise.all([getActiveProgram(), listPrograms(), listWorkouts(), getBodyGoal()]);
      setBodyGoal(goal);
      setProgram(active);
      setPrograms(list);
      setWorkouts(ws);
      setVersion((v) => v + 1);
      setError(null);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Ohjelma-välilehdellä voi katsella muutakin kuin aktiivista ohjelmaa.
  useEffect(() => {
    const id = viewedId ?? program?.id ?? null;
    if (id === null) return setViewed(null);
    if (id === program?.id) return setViewed(program);
    getProgram(id).then((p) => (p ? setViewed(p) : setViewedId(null)));
  }, [viewedId, program, version]);

  async function start(day: ProgramDay, budgetMin: number | null = null, readiness: Readiness | null = null) {
    const d = await buildDraft(program, day, budgetMin, readiness);
    setDraft(d);
    localStorage.setItem("treeni.activeWorkout", JSON.stringify(d));
    setInSession(true);
  }

  if (!loaded) return <p className="muted">Ladataan…</p>;
  if (error)
    return (
      <section>
        <h2>Treeni</h2>
        <p className="error">{error}</p>
      </section>
    );

  if (!program || wizard)
    return (
      <Wizard
        first={!program}
        previous={program}
        onCancel={program ? () => setWizard(false) : undefined}
        onDone={() => {
          setWizard(false);
          setViewedId(null);
          // Uusi ohjelma näkyy heti Tänään-sivulla, josta ensimmäinen treeni aloitetaan.
          navigate("home");
        }}
      />
    );

  if (draft && inSession)
    return (
      <WorkoutSession
        draft={draft}
        onChange={(d) => {
          setDraft(d);
          if (!d) reload();
        }}
        onClose={() => {
          setInSession(false);
          // Treenin jälkeen (tai pienennettäessä) palataan päivän näkymään.
          navigate("home");
        }}
      />
    );

  return (
    <div className="training">
      <nav className="subtabs" role="tablist">
        {SUBTABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === tab} className={t.id === tab ? "subtab active" : "subtab"} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
        <span className="subtabs-info muted">
          {program.name}
          {bodyGoal && ` · Tavoite: ${BODY_GOAL_LABEL[bodyGoal]}`}
        </span>
      </nav>
      {!isTauri() && <p className="dev-note">Selaintila: data tallentuu vain tämän selaimen muistiin.</p>}

      {tab === "calendar" && <CalendarView program={program} workouts={workouts} canStart={!draft} onStart={start} />}
      {tab === "program" && viewed && (
        <ProgramEditor
          key={viewed.id}
          program={viewed}
          programs={programs}
          onChanged={reload}
          onSelect={(id) => setViewedId(id)}
          onNew={() => setWizard(true)}
        />
      )}
      {tab === "history" && <HistoryView workouts={workouts} onChanged={reload} />}
      {tab === "progress" && <ProgressView version={version} level={program.level} />}
      {tab === "stretching" && <StretchingView program={program} workouts={workouts} />}
    </div>
  );
}
