import { useEffect, useMemo, useState } from "react";
import { ROUTINE_INFO, type Routine, type RoutineType } from "../../stretching/generator";
import { DEFAULT_GOAL, getStretchGoal, type StretchGoal } from "../../stretching/repo";
import { planRoutine } from "../../stretching/plan";
import { suggestStretching } from "../../stretching/today";
import { breaksToday, streak } from "../../stretching/stats";
import { getReminderSettings, plannedBreaks, type ReminderSettings } from "../../stretching/reminder";
import { listMobilityResults, suggestsAnteriorTilt } from "../../stretching/mobility";
import type { MuscleGroup } from "../../data/exercises";
import { todayIso } from "../../training/dates";
import StretchSession from "./StretchSession";
import { useStretchSessions } from "./hooks";
import "./stretching.css";

/** Tänään-näkymän venyttelykortti: päivän ehdotukset yhdellä painalluksella (#63). */
export default function StretchTodayCard({
  isTrainingDay,
  trainedToday,
  muscleGroups,
  hide = [],
}: {
  isTrainingDay: boolean;
  trainedToday: boolean;
  muscleGroups: MuscleGroup[];
  /** Ehdotukset, jotka näytetään muualla (Tänään-sivulla lämmittely on treenikortissa). */
  hide?: RoutineType[];
}) {
  const today = todayIso();
  const { sessions } = useStretchSessions();
  const [goal, setGoal] = useState<StretchGoal>(DEFAULT_GOAL);
  const [reminder, setReminder] = useState<ReminderSettings | null>(null);
  const [pelvisFlag, setPelvisFlag] = useState(false);
  const [running, setRunning] = useState<Routine | null>(null);

  useEffect(() => {
    getStretchGoal().then(setGoal).catch(() => undefined);
    getReminderSettings().then(setReminder);
    listMobilityResults()
      .then(([last]) => setPelvisFlag(last ? suggestsAnteriorTilt(last.answers) : false))
      .catch(() => undefined);
  }, []);

  const suggestions = useMemo(
    () => suggestStretching({ today, isTrainingDay, trainedToday, goal, sessions, pelvisFlag }).filter((s) => !hide.includes(s.type)),
    [today, isTrainingDay, trainedToday, goal, sessions, pelvisFlag, hide],
  );
  const start = (type: RoutineType, minutes: number) => planRoutine(type, minutes, muscleGroups).then(setRunning);
  const days = streak(sessions, today);
  const breaks = breaksToday(sessions, today);
  if (suggestions.length === 0 && !running) return null;

  return (
    <section className="stretch-card">
      <h3>
        Venyttely tänään{" "}
        {days > 0 && <span className="muted small">· {days} päivän putki</span>}
      </h3>
      <div className="row">
        {suggestions.map((s) => (
          <button key={s.type} className={s.done ? "btn" : "btn primary"} title={s.reason} onClick={() => start(s.type, s.minutes)}>
            {s.done ? "✓ " : "▶ "}
            {ROUTINE_INFO[s.type].label} {s.minutes} min
          </button>
        ))}
        {reminder?.enabled && suggestions.some((s) => s.type === "taukojumppa") && (
          <span className="muted small">
            {breaks}/{plannedBreaks(reminder)} taukoa tänään
          </span>
        )}
      </div>
      {suggestions[0] && <p className="muted small" style={{ margin: "0.4rem 0 0" }}>{suggestions[0].reason}</p>}
      {running && <StretchSession routine={running} onClose={() => setRunning(null)} />}
    </section>
  );
}

/** Treenin päätteeksi: "Venyttele 5 min" käynnistää treenin jälkeisen rutiinin suoraan. */
export function PostWorkoutStretch({ muscleGroups }: { muscleGroups: MuscleGroup[] }) {
  const [running, setRunning] = useState<Routine | null>(null);
  const [done, setDone] = useState(false);
  return (
    <>
      <button className="btn primary" disabled={done} onClick={() => planRoutine("treenin-jalkeen", 5, muscleGroups).then(setRunning)}>
        {done ? "✓ Venytelty" : "Venyttele 5 min"}
      </button>
      {running && (
        <StretchSession
          routine={running}
          onClose={(logged) => {
            setRunning(null);
            if (logged) setDone(true);
          }}
        />
      )}
    </>
  );
}
