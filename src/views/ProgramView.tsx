import { useCallback, useEffect, useState } from "react";
import { getActiveProgram, getInventory, getProfile, getProgram, listPrograms, listWorkouts, createProgram, setSetting } from "../training/repo";
import type { Program, ProgramDay, ProgramSummary, WorkoutSummary } from "../training/repo";
import { NEW_BLOCK_KEY, buildDraft, getBodyGoal, loadDraft, type WorkoutDraft } from "../training/session";
import { BODY_GOAL_LABEL } from "../training/adjust";
import { generateProgram } from "../training/generator";
import { listAvoided, type Readiness } from "../training/prefs";
import { isTauri } from "../db";
import Wizard from "./training/Wizard";
import TodayView from "./training/TodayView";
import CalendarView from "./training/CalendarView";
import ProgramEditor from "./training/ProgramEditor";
import WorkoutSession from "./training/WorkoutSession";
import HistoryView from "./training/HistoryView";
import ProgressView from "./training/ProgressView";
import StretchingView from "./stretching/StretchingView";

const SUBTABS = [
  { id: "today", label: "Tänään" },
  { id: "calendar", label: "Kalenteri" },
  { id: "program", label: "Ohjelma" },
  { id: "history", label: "Historia" },
  { id: "progress", label: "Edistyminen" },
  { id: "stretching", label: "Venyttely" },
] as const;
type SubTab = (typeof SUBTABS)[number]["id"];

/** Treeni-välilehti: ohjelma, kalenteri, kirjaus, historia ja edistyminen. */
export default function ProgramView() {
  const [tab, setTab] = useState<SubTab>("today");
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

  async function newBlock(levelUp: boolean) {
    if (!program?.level || !program.goal) return setWizard(true);
    const [profile, inventory, avoided, bodyGoal] = await Promise.all([getProfile(), getInventory(), listAvoided(), getBodyGoal()]);
    // Uusi jakso ottaa käyttöön nykyiset välineet ja painot (#37).
    const settings = {
      level: levelUp ? ("keskitaso" as const) : program.level,
      // Massakausi (#54) ohjaa ohjelman lihasmassatavoitteeseen; muut kehon tavoitteet pitävät ohjelman tavoitteen.
      goal: bodyGoal === "massa" ? ("lihasmassa" as const) : program.goal,
      weekdays: program.weekdays,
      equipment: inventory.items,
      inventory,
      avoid: avoided.map((a) => a.slug),
      bodyweightKg: profile.weightKg,
      sex: profile.sex,
      variation: program.variation + 1,
    };
    await createProgram(settings, generateProgram(settings));
    await setSetting(NEW_BLOCK_KEY, "");
    await reload();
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
          setTab("today");
          reload();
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
          reload();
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

      {tab === "today" && (
        <TodayView program={program} workouts={workouts} draft={draft} onStart={start} onResume={() => setInSession(true)} onNewBlock={newBlock} />
      )}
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
