import { useMemo, useState } from "react";
import { EXERCISES, MUSCLE_GROUPS } from "../../data/exercises";
import { customExercises } from "../../data/customExercises";
import { formatShort, todayIso } from "../../training/dates";
import { fmtNum } from "../../training/format";
import { GOAL_STATUS_LABEL, addGoal, deleteGoal, goalKindFor, goalProgress, goalText, listGoals, type GoalKind } from "../../training/goals";
import type { SetRow } from "../../training/stats";
import { ConfirmButton, exerciseName, useAsync } from "./shared";

/** Tavoitteet ja ennuste (#49). */
export default function GoalsPanel({ rows }: { rows: SetRow[] }) {
  const [version, setVersion] = useState(0);
  const { data: goals, error } = useAsync(listGoals, version);
  const [adding, setAdding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const today = todayIso();
  const progress = useMemo(() => new Map((goals ?? []).map((g) => [g.id, goalProgress(g, rows, today)])), [goals, rows, today]);

  const run = (p: Promise<unknown>) =>
    p.then(() => {
      setActionError(null);
      setVersion((v) => v + 1);
    }).catch((e) => setActionError(String(e?.message ?? e)));

  return (
    <section className="panel goals">
      <header className="row">
        <h3>Tavoitteet</h3>
        {!adding && (
          <button className="btn" onClick={() => setAdding(true)}>
            + Uusi tavoite
          </button>
        )}
      </header>
      {(error || actionError) && <p className="error">{error ?? actionError}</p>}
      {adding && (
        <GoalForm
          onCancel={() => setAdding(false)}
          onSave={(g) => {
            setAdding(false);
            run(addGoal(g));
          }}
        />
      )}
      {goals && goals.length === 0 && !adding && (
        <p className="muted">Aseta liikkeelle tavoite, esim. 20 punnerrusta tai 22 kg hauiskääntö × 8, niin näet arvion, milloin se täyttyy.</p>
      )}
      {goals && goals.length > 0 && (
        <ul className="goal-list">
          {goals.map((g) => {
            const p = progress.get(g.id)!;
            return (
              <li key={g.id} className={`goal goal-${p.status}`}>
                <div className="goal-head">
                  <strong>{exerciseName(g.slug)}</strong>
                  <span>{goalText(g)}</span>
                  <span className={`status-chip status-${p.status}`}>
                    {p.status === "saavutettu" ? "✓ " : p.status === "jaljessa" ? "! " : ""}
                    {GOAL_STATUS_LABEL[p.status]}
                  </span>
                  <ConfirmButton question="Poistetaanko tavoite?" onConfirm={() => run(deleteGoal(g.id))} className="btn small">
                    Poista
                  </ConfirmButton>
                </div>
                <div className="goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.share * 100)}>
                  <span style={{ width: `${Math.round(p.share * 100)}%` }} />
                </div>
                <p className="muted small">
                  {p.status === "saavutettu" && p.achievedOn && `Saavutettu ${formatShort(p.achievedOn)}`}
                  {p.status !== "saavutettu" && (
                    <>
                      Nyt {Math.round(p.share * 100)} % tavoitteesta
                      {g.kind === "paino" && ` (arvioitu maksimi ${fmtNum(p.current)} / ${fmtNum(p.target)} kg)`}.{" "}
                      {p.forecast
                        ? `Arvio nykyisellä tahdilla: ${formatShort(p.forecast)}`
                        : p.status === "ei-arviota"
                          ? "Arvio tarvitsee vähintään 3 treeniä viikon ajalta."
                          : "Kehitys ei viime viikkoina nouse kohti tavoitetta."}
                      {g.deadline && ` · takaraja ${formatShort(g.deadline)}`}
                    </>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function GoalForm({
  onSave,
  onCancel,
}: {
  onSave: (g: { slug: string; kind: GoalKind; targetValue: number; targetReps: number | null; deadline: string | null }) => void;
  onCancel: () => void;
}) {
  const all = useMemo(() => [...EXERCISES, ...customExercises()], []);
  const [slug, setSlug] = useState("punnerrus");
  const [value, setValue] = useState("");
  const [reps, setReps] = useState("8");
  const [deadline, setDeadline] = useState("");
  const kind = goalKindFor(slug);
  const v = Number(value.replace(",", "."));
  const r = Math.round(Number(reps));
  const valid = v > 0 && (kind !== "paino" || r > 0);

  return (
    <form
      className="goal-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave({ slug, kind, targetValue: v, targetReps: kind === "paino" ? r : null, deadline: deadline || null });
      }}
    >
      <label>
        Liike
        <select value={slug} onChange={(e) => setSlug(e.target.value)}>
          {MUSCLE_GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {all
                .filter((x) => x.muscleGroup === g)
                .map((x) => (
                  <option key={x.slug} value={x.slug}>
                    {x.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label>
        {kind === "paino" ? "Paino (kg)" : kind === "aika" ? "Aika (s)" : "Toistot"}
        <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={kind === "paino" ? "22" : kind === "aika" ? "90" : "20"} />
      </label>
      {kind === "paino" && (
        <label>
          × toistoa
          <input inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} />
        </label>
      )}
      <label>
        Takaraja (valinnainen)
        <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
      </label>
      <div className="row">
        <button className="btn primary" type="submit" disabled={!valid}>
          Tallenna tavoite
        </button>
        <button className="btn" type="button" onClick={onCancel}>
          Peruuta
        </button>
      </div>
    </form>
  );
}
