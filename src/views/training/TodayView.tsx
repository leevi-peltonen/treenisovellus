import { useCallback, useMemo, useState } from "react";
import { addDays, daysBetween, formatLong, formatShort, isoWeekday, todayIso, weekStart, WEEKDAY_SHORT } from "../../training/dates";
import { buildCalendar, nextPlanned, scheduleInputFor } from "../../training/schedule";
import { NEW_BLOCK_KEY, planDayFull, stalledExercises, startDeloadNow, type WorkoutDraft } from "../../training/session";
import { BODY_GOAL_LABEL, BUDGETS, STALL_LIMIT } from "../../training/adjust";
import { getSetting, setSetting } from "../../training/repo";
import { askReadiness, isLowReadiness, READINESS_LABEL, type Readiness } from "../../training/prefs";
import type { Program, ProgramDay, WorkoutSummary } from "../../training/repo";
import { fmtDuration, fmtVolume } from "../../training/format";
import { DayPlanList, exerciseName, useAsync } from "./shared";
import StretchTodayCard from "../stretching/StretchTodayCard";
import { trainingMuscleGroups } from "../stretching/hooks";
import WeeklyReviewCard from "./WeeklyReviewCard";
import CircuitCard from "../circuit/CircuitCard";
import { circuitSuggestionFor, useCircuitSessions } from "../circuit/hooks";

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
  onStart: (day: ProgramDay, budgetMin: number | null, readiness: Readiness | null) => void;
  onResume: () => void;
  onNewBlock: (levelUp: boolean) => void;
}) {
  const today = todayIso();
  const input = useMemo(() => scheduleInputFor(program, workouts, today), [program, workouts, today]);
  const next = useMemo(() => nextPlanned(input), [input]);
  const week = useMemo(() => buildCalendar(input, weekStart(today), addDays(weekStart(today), 6)), [input, today]);
  const doneToday = workouts.filter((w) => w.date === today);
  const nextDay = next ? program.days[next.dayIndex] : program.days[0];
  const [budget, setBudget] = useState<number | null>(null);
  // Päivän vire (#47): kysytään ennen aloitusta, ellei kysymystä ole kytketty pois.
  const ask = useAsync(askReadiness);
  const [asking, setAsking] = useState(false);
  const [readiness, setReadiness] = useState<Readiness>({ sleep: 2, energy: 2 });
  const [refresh, setRefresh] = useState(0);
  const plan = useAsync(
    useCallback(() => (nextDay ? planDayFull(nextDay, { program, budgetMin: budget }) : Promise.resolve(null)), [nextDay, program, budget]),
    `${workouts.length}-${refresh}`,
  );
  const stalled = useAsync(useCallback(() => stalledExercises(program), [program]), workouts.length);
  // Kehon tavoitteen vaihto (#54) ehdottaa uutta jaksoa
  const [goalChanged, setGoalChanged] = useState<string | null>(null);
  const goalPending = useAsync(useCallback(() => getSetting(NEW_BLOCK_KEY), []), program.id);
  const changedGoal = goalChanged ?? goalPending.data;
  const { sessions: circuits } = useCircuitSessions();
  const circuitSuggestion = circuitSuggestionFor(program, workouts, circuits, today);
  const circuitDays = new Set(circuits.map((c) => c.date));
  const deload = plan.data?.deload;
  const brk = plan.data?.breakInfo;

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
      <WeeklyReviewCard program={program} workouts={workouts} />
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

      {brk && (
        <div className="banner info">
          <span>
            {brk.sessionsSince === 0
              ? `Edellisestä treenistä on ${brk.daysOff} päivää. Painot ovat noin ${brk.pct} % kevyempiä ja palaavat tauon edeltävälle tasolle 2–3 treenissä, kun toistot menevät läpi.`
              : `Paluu ${brk.daysOff} päivän tauolta: painot nousevat takaisin tauon edeltävälle tasolle.`}
          </span>
        </div>
      )}

      {deload?.active && (
        <div className="banner info deload">
          <span>
            <strong>Kevennysviikko</strong> {formatShort(deload.from)}–{formatShort(deload.to)}
            {deload.reason === "jumitus" ? " (aloitettu jumituksen takia)" : " (jakson viimeinen viikko)"}: noin 40 % vähemmän sarjoja ja 10 %
            kevyemmät painot. Ensi viikolla jatketaan kevennystä edeltäneistä painoista.
          </span>
        </div>
      )}

      {changedGoal && changedGoal !== "-" && (
        <div className="banner">
          <span>
            Tavoite vaihtui: {BODY_GOAL_LABEL[changedGoal as keyof typeof BODY_GOAL_LABEL] ?? changedGoal}. Uusi jakso tekee ohjelman uudelleen
            nykyisillä tiedoilla{changedGoal === "massa" ? " lihasmassatavoitteella" : ""}.
          </span>
          <div className="row">
            <button
              className="btn primary"
              onClick={() => {
                setGoalChanged("-");
                onNewBlock(false);
              }}
            >
              Aloita uusi jakso
            </button>
            <button
              className="btn"
              onClick={() => {
                setGoalChanged("-");
                setSetting(NEW_BLOCK_KEY, "").catch(console.error);
              }}
            >
              Ei nyt
            </button>
          </div>
        </div>
      )}

      {!deload?.active && stalled.data && stalled.data.length >= STALL_LIMIT && (
        <div className="banner">
          <span>
            {stalled.data.length} liikettä on jumittanut ({stalled.data.map(exerciseName).join(", ")}). Kevyt palautumisviikko nyt auttaa
            jatkamaan nousua.
          </span>
          <button
            className="btn primary"
            onClick={() =>
              startDeloadNow(program.id)
                .then(() => setRefresh((n) => n + 1))
                .catch(console.error)
            }
          >
            Aloita kevennysviikko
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
            <div className="row budget-row">
              <span className="muted">Aikaa:</span>
              <div className="segmented" role="group" aria-label="Aikabudjetti">
                <button className={budget === null ? "active" : ""} onClick={() => setBudget(null)}>
                  Koko treeni{plan.data ? ` ~${plan.data.fullMinutes} min` : ""}
                </button>
                {BUDGETS.map((b) => (
                  <button key={b} className={budget === b ? "active" : ""} onClick={() => setBudget(b)}>
                    {b} min
                  </button>
                ))}
              </div>
              {plan.data?.shortened && <span className="hint-text">Lyhennetty: arvio noin {plan.data.minutes} min, päälikkeet pysyvät.</span>}
              {budget !== null && plan.data && !plan.data.shortened && <span className="hint-text">Koko treeni mahtuu aikaan.</span>}
            </div>
            {plan.data?.bodyGoal && plan.data.bodyGoal !== "yllapito" && !deload?.active && (
              <p className="hint-text">
                Tavoite {BODY_GOAL_LABEL[plan.data.bodyGoal].toLowerCase()}:{" "}
                {plan.data.bodyGoal === "pudotus"
                  ? "apuliikkeissä noin 20 % vähemmän sarjoja, ja painot pidetään, vaikka toistot jäisivät vajaaksi."
                  : "apuliikkeissä noin 20 % enemmän sarjoja."}
              </p>
            )}
            <div className="row">
              <button
                className="btn primary big"
                onClick={() => (ask.data === false ? onStart(nextDay, budget, null) : setAsking(true))}
                disabled={!!draft || asking}
              >
                {isToday ? "Aloita treeni" : "Treenaa silti nyt"}
              </button>
              <span className="muted">
                {plan.data
                  ? `${plan.data.items.length} liikettä · ${plan.data.items.reduce((n, e) => n + e.sets, 0)} sarjaa · noin ${plan.data.minutes} min`
                  : `${nextDay.exercises.length} liikettä`}
              </span>
            </div>
            {asking && (
              <div className="readiness">
                <h3>Miten tänään menee?</h3>
                {(["sleep", "energy"] as const).map((k) => (
                  <div key={k} className="row">
                    <span className="readiness-label">{k === "sleep" ? "Uni" : "Energia"}</span>
                    <div className="segmented" role="group" aria-label={k === "sleep" ? "Uni" : "Energia"}>
                      {[1, 2, 3].map((v) => (
                        <button key={v} className={readiness[k] === v ? "active" : ""} onClick={() => setReadiness((r) => ({ ...r, [k]: v }))}>
                          {READINESS_LABEL[v]}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {isLowReadiness(readiness) && (
                  <p className="hint-text">Kevyempi päivä: apuliikkeistä lähtee yksi sarja, eivätkä painot nouse tänään.</p>
                )}
                <div className="row">
                  <button
                    className="btn primary"
                    onClick={() => {
                      setAsking(false);
                      onStart(nextDay, budget, readiness);
                    }}
                  >
                    Aloita
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      setAsking(false);
                      onStart(nextDay, budget, null);
                    }}
                  >
                    Ohita
                  </button>
                </div>
              </div>
            )}
            {plan.data && <DayPlanList plan={plan.data.items} />}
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

      <CircuitCard level={program.level} suggestion={circuitSuggestion} />

      <section className="week">
        <h3>
          Tämä viikko <span className="muted">· {weekDone}/{weekPlanned} treeniä</span>
        </h3>
        <div className="week-strip">
          {week.map((d) => (
            <div
              key={d.date}
              className={`week-day${d.date === today ? " today" : ""}${d.done.length ? " done" : ""}${d.missed ? " missed" : ""}${deload?.active && d.date >= deload.from && d.date <= deload.to ? " deload" : ""}`}
            >
              <span className="wd">{WEEKDAY_SHORT[isoWeekday(d.date) - 1]}</span>
              <span className="label">
                {d.done.length ? "✓ " + (d.done.length > 1 ? `${d.done.length} treeniä` : workouts.find((w) => w.id === d.done[0].id)?.dayName ?? "treeni") : circuitDays.has(d.date) ? "✓ kuntopiiri" : d.planned !== null ? program.days[d.planned]?.name : d.missed ? "väliin" : "lepo"}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
