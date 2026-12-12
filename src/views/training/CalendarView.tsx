import { useCallback, useMemo, useState } from "react";
import { addDays, formatLong, isoWeekday, MONTHS, toIsoDate, todayIso, weekStart, WEEKDAY_SHORT } from "../../training/dates";
import { buildCalendar, scheduleInputFor } from "../../training/schedule";
import { manualDeloadStart, planDay } from "../../training/session";
import { deloadWeek } from "../../training/adjust";
import { getWorkoutSets, type Program, type ProgramDay, type WorkoutSummary } from "../../training/repo";
import { fmtDuration, fmtSets, fmtVolume } from "../../training/format";
import { DayPlanList, ExerciseLink, useAsync } from "./shared";
import { useStretchSessions } from "../stretching/hooks";
import { routineLabel } from "../stretching/StretchSession";
import { useCircuitSessions } from "../circuit/hooks";
import "../circuit/circuit.css";

export default function CalendarView({
  program,
  workouts,
  canStart,
  onStart,
}: {
  program: Program;
  workouts: WorkoutSummary[];
  canStart: boolean;
  onStart: (day: ProgramDay) => void;
}) {
  const today = todayIso();
  const [month, setMonth] = useState(() => today.slice(0, 7)); // YYYY-MM
  const [selected, setSelected] = useState(today);

  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const last = toIsoDate(new Date(y, m, 0));
  const gridStart = weekStart(first);
  const gridEnd = addDays(weekStart(last), 6);

  const input = useMemo(() => scheduleInputFor(program, workouts, today), [program, workouts, today]);
  const days = useMemo(() => buildCalendar(input, gridStart < today ? gridStart : today, gridEnd > today ? gridEnd : today), [input, gridStart, gridEnd, today]);
  const grid = days.filter((d) => d.date >= gridStart && d.date <= gridEnd);
  const sel = days.find((d) => d.date === selected) ?? buildCalendar(input, selected, selected)[0];

  const shiftMonth = (n: number) => {
    const d = new Date(y, m - 1 + n, 1);
    setMonth(toIsoDate(d).slice(0, 7));
  };
  const workoutById = new Map(workouts.map((w) => [w.id, w]));
  const { sessions: stretches } = useStretchSessions();
  const stretchDays = new Set(stretches.map((s) => s.date));
  const { sessions: circuits } = useCircuitSessions();
  const circuitDays = new Set(circuits.map((c) => c.date));
  // Kevennysviikot (#39): jakson viimeinen viikko ja käsin aloitettu kevennys.
  const manual = useAsync(useCallback(() => manualDeloadStart(program.id), [program.id]));
  const deloads = useMemo(() => deloadWeek(program, manual.data ?? null), [program, manual.data]);
  const isDeload = (date: string) => deloads.some((w) => date >= w.from && date <= w.to);

  return (
    <div className="calendar-layout">
      <section className="calendar">
        <header className="calendar-head">
          <button className="btn" onClick={() => shiftMonth(-1)} aria-label="Edellinen kuukausi">
            ‹
          </button>
          <h3>
            {MONTHS[m - 1]} {y}
          </h3>
          <button className="btn" onClick={() => shiftMonth(1)} aria-label="Seuraava kuukausi">
            ›
          </button>
          <button
            className="btn"
            onClick={() => {
              setMonth(today.slice(0, 7));
              setSelected(today);
            }}
          >
            Tänään
          </button>
        </header>
        <div className="cal-grid">
          {WEEKDAY_SHORT.map((w) => (
            <div key={w} className="cal-wd">
              {w}
            </div>
          ))}
          {grid.map((d) => {
            const cls = [
              "cal-day",
              d.date.slice(0, 7) !== month && "other",
              d.date === today && "today",
              d.date === selected && "selected",
              d.done.length > 0 && "done",
              d.missed && "missed",
              isDeload(d.date) && "deload",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <button key={d.date} className={cls} onClick={() => setSelected(d.date)}>
                <span className="num">{Number(d.date.slice(8))}</span>
                {d.done.map((w) => (
                  <span key={w.id} className="tag done">
                    ✓ {workoutById.get(w.id)?.dayName ?? "treeni"}
                  </span>
                ))}
                {d.planned !== null && <span className="tag planned">{program.days[d.planned]?.name}</span>}
                {d.missed && <span className="tag missed">väliin</span>}
                {circuitDays.has(d.date) && <span className="cal-circuit">● kuntopiiri</span>}
                {stretchDays.has(d.date) && <span className="cal-stretch">● venytelty</span>}
                {isDeload(d.date) && (d.planned !== null || d.done.length > 0) && <span className="tag deload">kevennys</span>}
              </button>
            );
          })}
        </div>
        <p className="legend-row">
          <span className="tag planned">suunniteltu</span> <span className="tag done">✓ tehty</span> <span className="tag missed">väliin jäänyt</span>{" "}
          <span className="tag deload">kevennysviikko</span>
          <span className="muted"> · Väliin jäänyt treeni siirtyy seuraavalle treenipäivälle.</span>
        </p>
      </section>

      <aside className="calendar-detail">
        <h3>{formatLong(selected)}</h3>
        {sel?.done.map((w) => <DoneWorkout key={w.id} workout={workoutById.get(w.id)!} />)}
        {sel && sel.planned !== null && program.days[sel.planned] && (
          <PlannedDay day={program.days[sel.planned]} program={program} date={selected} canStart={canStart} isToday={selected === today} onStart={onStart} />
        )}
        {sel?.missed && <p className="muted">Treeni jäi väliin. Se tehdään seuraavana treenipäivänä.</p>}
        {circuits
          .filter((c) => c.date === selected)
          .map((c) => (
            <p key={`piiri-${c.id}`} className="done-note">
              ✓ Kuntopiiri: {c.roundsDone}/{c.rounds} kierrosta, {Math.max(1, Math.round(c.durationSec / 60))} min
            </p>
          ))}
        {stretches
          .filter((s) => s.date === selected)
          .map((s) => (
            <p key={`venyttely-${s.id}`} className="done-note">
              ✓ Venyttely: {routineLabel({ type: s.routineType })}, {Math.max(1, Math.round(s.durationSec / 60))} min
            </p>
          ))}
        {sel && sel.done.length === 0 && sel.planned === null && !sel.missed && !circuitDays.has(selected) && (
          <p className="muted">{selected < today ? "Ei treeniä." : program.weekdays.includes(isoWeekday(selected)) ? "Treenipäivä." : "Lepopäivä."}</p>
        )}
      </aside>
    </div>
  );
}

function PlannedDay({
  day,
  program,
  date,
  canStart,
  isToday,
  onStart,
}: {
  day: ProgramDay;
  program: Program;
  date: string;
  canStart: boolean;
  isToday: boolean;
  onStart: (d: ProgramDay) => void;
}) {
  const plan = useAsync(useCallback(() => planDay(day, { program, date }), [day, program, date]));
  return (
    <div>
      <h4>{day.name}</h4>
      {plan.data && <DayPlanList compact plan={plan.data} />}
      <button className="btn primary" disabled={!canStart} onClick={() => onStart(day)}>
        {isToday ? "Aloita treeni" : "Tee tämä treeni nyt"}
      </button>
    </div>
  );
}

function DoneWorkout({ workout }: { workout: WorkoutSummary }) {
  const sets = useAsync(useCallback(() => getWorkoutSets(workout.id), [workout.id]));
  const groups = new Map<string, { reps: number; weightKg: number | null }[]>();
  for (const s of sets.data ?? []) groups.set(s.slug, [...(groups.get(s.slug) ?? []), s]);
  return (
    <div className="done-workout">
      <h4>✓ {workout.dayName ?? "Treeni"}</h4>
      <p className="muted">
        {workout.setCount} sarjaa · {fmtVolume(workout.volume)}
        {workout.durationSec ? ` · ${fmtDuration(workout.durationSec)}` : ""}
      </p>
      <ul className="set-summary">
        {[...groups].map(([slug, s]) => (
          <li key={slug}>
            <ExerciseLink slug={slug} /> <span className="sub">{fmtSets(slug, s)}</span>
          </li>
        ))}
      </ul>
      {workout.notes && <p className="notes">{workout.notes}</p>}
    </div>
  );
}
