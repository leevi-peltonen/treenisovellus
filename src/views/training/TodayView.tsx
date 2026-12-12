import { useCallback, useMemo } from "react";
import { addDays, daysBetween, formatLong, formatShort, isoWeekday, todayIso, weekStart, WEEKDAY_SHORT } from "../../training/dates";
import { buildCalendar, nextPlanned, scheduleInputFor } from "../../training/schedule";
import { planDay, type WorkoutDraft } from "../../training/session";
import type { Program, ProgramDay, WorkoutSummary } from "../../training/repo";
import { fmtDuration, fmtVolume } from "../../training/format";
import { DayPlanList, useAsync } from "./shared";
import StretchTodayCard from "../stretching/StretchTodayCard";
import { trainingMuscleGroups } from "../stretching/hooks";

export default function TodayView({
  program,
  workouts,
  draft,
  onStart,
  onResume,
  onNewBlock,
}: {
  program: Program;
  workouts: WorkoutSummary[];
  draft: WorkoutDraft | null;
  onStart: (day: ProgramDay) => void;
  onResume: () => void;
  onNewBlock: (levelUp: boolean) => void;
}) {
  const today = todayIso();
  const input = useMemo(() => scheduleInputFor(program, workouts, today), [program, workouts, today]);
  const next = useMemo(() => nextPlanned(input), [input]);
  const week = useMemo(() => buildCalendar(input, weekStart(today), addDays(weekStart(today), 6)), [input, today]);
  const doneToday = workouts.filter((w) => w.date === today);
  const nextDay = next ? program.days[next.dayIndex] : program.days[0];
  const plan = useAsync(useCallback(() => (nextDay ? planDay(nextDay) : Promise.resolve([])), [nextDay]), workouts.length);

  const isToday = next?.date === today;
  const weekPlanned = week.filter((d) => d.isTraining).length;
  const weekDone = week.filter((d) => d.done.length > 0).length;

  // Jaksotus (#34): jakson lopussa ehdotetaan uutta jaksoa ja aloittelijalle tason nostoa.
  const weeksIn = Math.floor(daysBetween(program.startDate, today) / 7);
  const programWorkouts = workouts.filter((w) => w.programId === program.id).length;
  const blockDone = weeksIn >= program.blockWeeks;
  const levelUp = blockDone && program.level === "aloittelija" && programWorkouts >= program.weekdays.length * program.blockWeeks * 0.75;

  return (
    <div className="today">
      {draft && (
        <div className="banner">
          <span>
            Treeni <strong>{draft.dayName}</strong> on kesken.
          </span>
          <button className="btn primary" onClick={onResume}>
            Jatka treeniä
          </button>
        </div>
      )}

      {blockDone && (
        <div className="banner info">
          <span>
            {program.blockWeeks} viikon jakso on takana.{" "}
            {levelUp ? "Olet treenannut tasaisesti: on aika siirtyä keskitasolle." : "Uusi jakso vaihtaa apuliikkeet, painot jatkuvat historiasta."}
          </span>
          <button className="btn primary" onClick={() => onNewBlock(levelUp)}>
            {levelUp ? "Luo uusi jakso keskitasolla" : "Luo uusi jakso"}
          </button>
        </div>
      )}

      <section className="hero">
        <p className="eyebrow">{formatLong(today)}</p>
        {doneToday.length > 0 && (
          <p className="done-note">
            ✓ Tänään treenattu: {doneToday.map((w) => `${w.dayName ?? "treeni"} (${w.setCount} sarjaa, ${fmtVolume(w.volume)}${w.durationSec ? `, ${fmtDuration(w.durationSec)}` : ""})`).join(", ")}
          </p>
        )}
        {nextDay ? (
          <>
            <h2>
              {isToday ? "Tänään: " : doneToday.length ? "Seuraavaksi: " : "Lepopäivä. Seuraava treeni: "}
              {nextDay.name}
            </h2>
            {!isToday && next && <p className="muted">{formatShort(next.date)}</p>}
            <div className="row">
              <button className="btn primary big" onClick={() => onStart(nextDay)} disabled={!!draft}>
                {isToday ? "Aloita treeni" : "Treenaa silti nyt"}
              </button>
              <span className="muted">
                {nextDay.exercises.length} liikettä · {nextDay.exercises.reduce((n, e) => n + e.sets, 0)} sarjaa
              </span>
            </div>
            {plan.data && <DayPlanList plan={plan.data} />}
            {plan.error && <p className="error">{plan.error}</p>}
          </>
        ) : (
          <p className="muted">Ohjelmassa ei ole päiviä. Lisää päivä Ohjelma-välilehdellä.</p>
        )}
      </section>

      <StretchTodayCard
        isTrainingDay={isToday || doneToday.length > 0}
        trainedToday={doneToday.length > 0}
        muscleGroups={trainingMuscleGroups(program, workouts, today, next?.dayIndex)}
      />

      <section className="week">
        <h3>
          Tämä viikko <span className="muted">· {weekDone}/{weekPlanned} treeniä</span>
        </h3>
        <div className="week-strip">
          {week.map((d) => (
            <div key={d.date} className={`week-day${d.date === today ? " today" : ""}${d.done.length ? " done" : ""}${d.missed ? " missed" : ""}`}>
              <span className="wd">{WEEKDAY_SHORT[isoWeekday(d.date) - 1]}</span>
              <span className="label">
                {d.done.length ? "✓ " + (d.done.length > 1 ? `${d.done.length} treeniä` : workouts.find((w) => w.id === d.done[0].id)?.dayName ?? "treeni") : d.planned !== null ? program.days[d.planned]?.name : d.missed ? "väliin" : "lepo"}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
