import { useMemo } from "react";
import { addDays, isoWeekday, todayIso, weekStart, WEEKDAY_SHORT } from "../../training/dates";
import { buildCalendar, scheduleInputFor } from "../../training/schedule";
import type { DeloadStatus } from "../../training/adjust";
import type { Program, WorkoutSummary } from "../../training/repo";
import type { CircuitSession } from "../../circuit/repo";
import type { StretchSession } from "../../stretching/repo";

/** Tämä viikko: viikkonauha (tehty, suunniteltu, lepo) ja viikon treenit, kuntopiirit ja venyttelyt. */
export default function WeekCard({
  program,
  workouts,
  circuits,
  stretches,
  deload,
}: {
  program: Program;
  workouts: WorkoutSummary[];
  circuits: CircuitSession[];
  stretches: StretchSession[];
  deload: DeloadStatus | null;
}) {
  const today = todayIso();
  const monday = weekStart(today);
  const week = useMemo(() => buildCalendar(scheduleInputFor(program, workouts, today), monday, addDays(monday, 6)), [program, workouts, today, monday]);
  const circuitDays = new Set(circuits.map((c) => c.date));
  const weekPlanned = week.filter((d) => d.isTraining).length;
  const weekDone = week.filter((d) => d.done.length > 0).length;
  const weekCircuits = circuits.filter((c) => c.date >= monday && c.date <= today).length;
  const weekStretches = stretches.filter((s) => s.date >= monday && s.date <= today && s.routineType !== "taukojumppa").length;

  return (
    <section className="panel home-card">
      <h3>Tämä viikko</h3>
      <div className="week-strip compact">
        {week.map((d) => (
          <div
            key={d.date}
            className={`week-day${d.date === today ? " today" : ""}${d.done.length ? " done" : ""}${d.missed ? " missed" : ""}${deload?.active && d.date >= deload.from && d.date <= deload.to ? " deload" : ""}`}
          >
            <span className="wd">{WEEKDAY_SHORT[isoWeekday(d.date) - 1]}</span>
            <span className="label">
              {d.done.length
                ? "✓ " + (workouts.find((w) => w.id === d.done[0].id)?.dayName ?? "treeni")
                : circuitDays.has(d.date)
                  ? "✓ piiri"
                  : d.planned !== null
                    ? program.days[d.planned]?.name
                    : d.missed
                      ? "väliin"
                      : "lepo"}
            </span>
          </div>
        ))}
      </div>
      <p className="muted small">
        {weekDone}/{weekPlanned} treeniä
        {weekCircuits > 0 && ` · ${weekCircuits} ${weekCircuits === 1 ? "kuntopiiri" : "kuntopiiriä"}`} · {weekStretches} venyttelyä
      </p>
    </section>
  );
}
