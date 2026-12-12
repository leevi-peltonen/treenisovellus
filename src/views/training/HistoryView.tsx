import { useEffect, useState } from "react";
import { formatLong, MONTHS } from "../../training/dates";
import { metaFor, unitLabel } from "../../training/meta";
import {
  deleteWorkout,
  deleteWorkoutSet,
  getWorkoutSets,
  updateWorkoutNotes,
  updateWorkoutSet,
  type WorkoutSet,
  type WorkoutSummary,
} from "../../training/repo";
import { fmtDuration, fmtVolume } from "../../training/format";
import { ConfirmButton, ExerciseLink, NumInput } from "./shared";

export default function HistoryView({ workouts, onChanged }: { workouts: WorkoutSummary[]; onChanged: () => void }) {
  const [selected, setSelected] = useState<number | null>(workouts[0]?.id ?? null);
  const current = workouts.find((w) => w.id === selected) ?? null;

  if (workouts.length === 0) return <p className="muted">Ei vielä kirjattuja treenejä. Aloita ensimmäinen Tänään-välilehdeltä.</p>;

  const byMonth = new Map<string, WorkoutSummary[]>();
  for (const w of workouts) byMonth.set(w.date.slice(0, 7), [...(byMonth.get(w.date.slice(0, 7)) ?? []), w]);

  return (
    <div className="history">
      <aside className="history-list">
        {[...byMonth].map(([month, list]) => (
          <div key={month}>
            <h4>
              {MONTHS[Number(month.slice(5)) - 1]} {month.slice(0, 4)} <span className="muted">· {list.length} treeniä</span>
            </h4>
            <ul>
              {list.map((w) => (
                <li key={w.id}>
                  <button className={w.id === selected ? "item active" : "item"} onClick={() => setSelected(w.id)}>
                    <span className="item-name">{w.dayName ?? "Treeni"}</span>
                    <span className="item-meta">
                      {formatLong(w.date)} · {w.setCount} sarjaa · {fmtVolume(w.volume)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </aside>
      {current && (
        <WorkoutDetail
          key={current.id}
          workout={current}
          onChanged={onChanged}
          onDeleted={() => {
            setSelected(null);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function WorkoutDetail({ workout, onChanged, onDeleted }: { workout: WorkoutSummary; onChanged: () => void; onDeleted: () => void }) {
  const [sets, setSets] = useState<WorkoutSet[]>([]);
  const [notes, setNotes] = useState(workout.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const load = () => getWorkoutSets(workout.id).then(setSets).catch((e) => setError(String(e)));
  useEffect(() => {
    load();
  }, [workout.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = (p: Promise<unknown>) =>
    p
      .then(() => {
        load();
        onChanged();
      })
      .catch((e) => setError(String(e?.message ?? e)));

  const groups: [string, WorkoutSet[]][] = [];
  for (const s of sets) {
    const g = groups.find(([slug]) => slug === s.slug);
    if (g) g[1].push(s);
    else groups.push([s.slug, [s]]);
  }

  return (
    <section className="history-detail">
      <header>
        <div>
          <h2>{workout.dayName ?? "Treeni"}</h2>
          <p className="muted">
            {formatLong(workout.date)} klo {workout.performedAt.slice(11, 16)} · {workout.setCount} sarjaa · {fmtVolume(workout.volume)}
            {workout.durationSec ? ` · ${fmtDuration(workout.durationSec)}` : ""}
          </p>
        </div>
        <ConfirmButton question="Poistetaanko treeni pysyvästi?" onConfirm={() => deleteWorkout(workout.id).then(onDeleted)}>
          Poista treeni
        </ConfirmButton>
      </header>
      {error && <p className="error">{error}</p>}

      {groups.map(([slug, list]) => {
        const weighted = metaFor(slug).load !== "kehonpaino";
        return (
          <div key={slug} className="session-ex">
            <h3>
              <ExerciseLink slug={slug} />
            </h3>
            <table className="sets">
              <thead>
                <tr>
                  <th>Sarja</th>
                  {weighted && <th>kg</th>}
                  <th>{unitLabel(slug) === "s" ? "s" : "toistot"}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((s, i) => (
                  <tr key={s.id}>
                    <td>{i + 1}</td>
                    {weighted && (
                      <td>
                        <NumInput commitOnBlur value={s.weightKg} onCommit={(n) => run(updateWorkoutSet({ ...s, weightKg: n }))} label="Paino" />
                      </td>
                    )}
                    <td>
                      <NumInput commitOnBlur value={s.reps} onCommit={(n) => n && run(updateWorkoutSet({ ...s, reps: Math.round(n) }))} label="Toistot" />
                    </td>
                    <td>
                      <ConfirmButton className="btn" question="Poista sarja?" onConfirm={() => run(deleteWorkoutSet(s.id))}>
                        ✕
                      </ConfirmButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      <div className="session-ex">
        <h3>Muistiinpano</h3>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (workout.notes ?? "") && run(updateWorkoutNotes(workout.id, notes))} />
      </div>
    </section>
  );
}
