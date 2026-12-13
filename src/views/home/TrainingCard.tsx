import { useCallback, useState } from "react";
import { formatLong, todayIso } from "../../training/dates";
import { planDayFull, type DayPlan, type WorkoutDraft } from "../../training/session";
import { BODY_GOAL_LABEL, BUDGETS } from "../../training/adjust";
import { askReadiness, isLowReadiness, READINESS_LABEL, type Readiness } from "../../training/prefs";
import type { Program, ProgramDay, WorkoutSummary } from "../../training/repo";
import { fmtRange } from "../../training/format";
import type { MuscleGroup } from "../../data/exercises";
import type { Routine } from "../../stretching/generator";
import { planRoutine } from "../../stretching/plan";
import StretchSession from "../stretching/StretchSession";
import { ExerciseLink, useAsync } from "../training/shared";

/**
 * Tänään-sivun treenikortti: päivän treeni lyhyesti ja aloitus suoraan. Ennen aloitusta
 * kysytään yhdellä kertaa aika (#42) ja vire (#47).
 */
export default function TrainingCard({
  program,
  workouts,
  day,
  nextDate,
  plan,
  draft,
  warmupGroups,
  onStart,
}: {
  program: Program;
  workouts: WorkoutSummary[];
  /** Seuraava ohjelman päivä (tänään tai myöhemmin). */
  day: ProgramDay | null;
  nextDate: string | null;
  plan: DayPlan | null;
  draft: WorkoutDraft | null;
  warmupGroups: MuscleGroup[];
  onStart: (day: ProgramDay, budgetMin: number | null, readiness: Readiness | null) => void;
}) {
  const today = todayIso();
  const doneToday = workouts.filter((w) => w.date === today);
  const isToday = nextDate === today;
  const [asking, setAsking] = useState(false);
  const [warmup, setWarmup] = useState<Routine | null>(null);

  if (!day)
    return (
      <section className="panel home-card">
        <h3>Treeni</h3>
        <p className="muted">Ohjelmassa ei ole päiviä. Lisää päivä Treeni → Ohjelma -välilehdellä.</p>
      </section>
    );

  const sets = plan ? plan.items.reduce((n, e) => n + e.sets, 0) : 0;

  return (
    <section className="panel home-card training-card">
      {doneToday.length > 0 ? (
        <>
          <h3>✓ Treenattu tänään</h3>
          <p className="muted">
            {doneToday.map((w) => w.dayName ?? "treeni").join(", ")}.{" "}
            {nextDate && nextDate !== today ? `Seuraavaksi ${day.name}, ${formatLong(nextDate).toLowerCase()}.` : "Hyvää palautumista."}
          </p>
        </>
      ) : isToday ? (
        <>
          <h3>Treeni: {day.name}</h3>
          {plan && (
            <p className="muted small">
              {plan.items.length} liikettä · {sets} sarjaa · noin {plan.fullMinutes} min
              {plan.items.some((it) => it.posture) ? " · sis. ryhtiosion" : ""}
            </p>
          )}
          {plan && (
            <ul className="home-plan">
              {plan.items.map((it, i) => (
                <li key={`${it.slug}-${i}`}>
                  <ExerciseLink slug={it.slug} />
                  <span className="muted small">
                    {it.sets} × {fmtRange(it.slug, it.repsMin, it.repsMax)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {plan?.bodyGoal && plan.bodyGoal !== "yllapito" && !plan.deload.active && (
            <p className="hint-text">
              Tavoite {BODY_GOAL_LABEL[plan.bodyGoal].toLowerCase()}:{" "}
              {plan.bodyGoal === "pudotus" ? "apuliikkeissä vähemmän sarjoja, painot pidetään." : "apuliikkeissä noin 20 % enemmän sarjoja."}
            </p>
          )}
        </>
      ) : (
        <>
          <h3>Lepopäivä</h3>
          <p className="muted">{nextDate ? `Seuraavaksi ${day.name}, ${formatLong(nextDate).toLowerCase()}.` : "Ohjelmassa ei ole tulevia treenejä."}</p>
        </>
      )}

      {!draft && !asking && (
        <div className="row">
          {isToday && doneToday.length === 0 && (
            <button className="btn" onClick={() => planRoutine("lammittely", 5, warmupGroups).then(setWarmup)}>
              ▶ Lämmittely 5 min
            </button>
          )}
          <button className={isToday && doneToday.length === 0 ? "btn primary big" : "btn"} onClick={() => setAsking(true)}>
            {isToday && doneToday.length === 0 ? "Aloita treeni" : doneToday.length > 0 ? "Treenaa uudelleen" : "Treenaa silti"}
          </button>
        </div>
      )}
      {asking && (
        <StartPrompt
          program={program}
          day={day}
          fullMinutes={plan?.fullMinutes ?? null}
          onCancel={() => setAsking(false)}
          onStart={(budget, readiness) => {
            setAsking(false);
            onStart(day, budget, readiness);
          }}
        />
      )}
      {warmup && <StretchSession routine={warmup} onClose={() => setWarmup(null)} />}
    </section>
  );
}

/** Aloituskysely: aika ja päivän vire yhdellä kertaa. Vire jää pois, jos se on kytketty pois Asetuksista. */
function StartPrompt({
  program,
  day,
  fullMinutes,
  onStart,
  onCancel,
}: {
  program: Program;
  day: ProgramDay;
  fullMinutes: number | null;
  onStart: (budget: number | null, readiness: Readiness | null) => void;
  onCancel: () => void;
}) {
  const ask = useAsync(askReadiness);
  const [budget, setBudget] = useState<number | null>(null);
  const [readiness, setReadiness] = useState<Readiness>({ sleep: 2, energy: 2 });
  const shortened = useAsync(
    useCallback(() => (budget === null ? Promise.resolve(null) : planDayFull(day, { program, budgetMin: budget })), [budget, day, program]),
  );

  return (
    <div className="readiness" role="group" aria-label="Treenin aloitus">
      <h3>Miten tänään menee?</h3>
      <div className="row">
        <span className="readiness-label">Aikaa</span>
        <div className="segmented" role="group" aria-label="Aikabudjetti">
          <button className={budget === null ? "active" : ""} onClick={() => setBudget(null)}>
            Koko treeni{fullMinutes ? ` ~${fullMinutes} min` : ""}
          </button>
          {BUDGETS.map((b) => (
            <button key={b} className={budget === b ? "active" : ""} onClick={() => setBudget(b)}>
              {b} min
            </button>
          ))}
        </div>
      </div>
      {budget !== null && shortened.data && (
        <p className="hint-text">
          {shortened.data.shortened ? `Lyhennetty: noin ${shortened.data.minutes} min, päälikkeet pysyvät.` : "Koko treeni mahtuu aikaan."}
        </p>
      )}
      {ask.data !== false &&
        (["sleep", "energy"] as const).map((k) => (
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
      {ask.data !== false && isLowReadiness(readiness) && (
        <p className="hint-text">Kevyempi päivä: apuliikkeistä lähtee yksi sarja, eivätkä painot nouse tänään.</p>
      )}
      <div className="row">
        <button className="btn primary big" onClick={() => onStart(budget, ask.data === false ? null : readiness)}>
          Aloita
        </button>
        {ask.data !== false && (
          <button className="btn" onClick={() => onStart(budget, null)} title="Aloita kysymättä virettä">
            Ohita
          </button>
        )}
        <button className="btn" onClick={onCancel}>
          Peruuta
        </button>
      </div>
    </div>
  );
}
