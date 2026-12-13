import { useCallback, useEffect, useState } from "react";
import { formatLong, MONTHS } from "../../training/dates";
import { navigate } from "../../nav";
import { isTimed, isWeighted } from "../../training/meta";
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
import { ConfirmButton, ExerciseLink, NumInput, useAsync } from "./shared";
import { FEEL_LABEL, READINESS_LABEL, workoutFeels } from "../../training/prefs";
import { LEVEL_INFO } from "../../training/generator";
import { deleteCircuitSession, type CircuitSession } from "../../circuit/repo";
import { useCircuitSessions } from "../circuit/hooks";
import { deleteStretchSession, type StretchSession } from "../../stretching/repo";
import { stretchBySlug } from "../../data/stretches";
import { routineLabel } from "../stretching/StretchSession";
import { useStretchSessions } from "../stretching/hooks";
import "../circuit/circuit.css";

type Entry = { key: string; date: string; performedAt: string } & (
  | { kind: "treeni"; workout: WorkoutSummary }
  | { kind: "piiri"; circuit: CircuitSession }
  | { kind: "venyttely"; stretch: StretchSession }
);

export default function HistoryView({ workouts, onChanged }: { workouts: WorkoutSummary[]; onChanged: () => void }) {
  // Kuntopiirit (#90) näkyvät historiassa omana tyyppinään treenien joukossa.
  const { sessions: circuits } = useCircuitSessions();
  // Venyttelyt (#110) samalla listalla; lyhyet taukojumpat näkyvät vain Venyttely-sivun tilastoissa.
  const { sessions: stretches } = useStretchSessions();
  const entries: Entry[] = [
    ...workouts.map((w) => ({ key: `t${w.id}`, date: w.date, performedAt: w.performedAt, kind: "treeni" as const, workout: w })),
    ...circuits.map((c) => ({ key: `p${c.id}`, date: c.date, performedAt: c.performedAt, kind: "piiri" as const, circuit: c })),
    ...stretches
      .filter((v) => v.routineType !== "taukojumppa")
      .map((v) => ({ key: `v${v.id}`, date: v.date, performedAt: v.performedAt, kind: "venyttely" as const, stretch: v })),
  ].sort((a, b) => b.performedAt.localeCompare(a.performedAt));
  const [selected, setSelected] = useState<string | null>(null);
  const current = entries.find((e) => e.key === selected) ?? entries[0] ?? null;

  if (entries.length === 0)
    return (
      <div className="empty-state">
        <p>Ei vielä kirjattuja treenejä. Tehdyt treenit, kuntopiirit ja venyttelyt kertyvät tähän.</p>
        <button className="btn primary" onClick={() => navigate("home")}>
          Aloita treeni Tänään-sivulta
        </button>
      </div>
    );

  const byMonth = new Map<string, Entry[]>();
  for (const e of entries) byMonth.set(e.date.slice(0, 7), [...(byMonth.get(e.date.slice(0, 7)) ?? []), e]);

  return (
    <div className="history">
      <aside className="history-list">
        {[...byMonth].map(([month, list]) => (
          <div key={month}>
            <h4>
              {MONTHS[Number(month.slice(5)) - 1]} {month.slice(0, 4)} <span className="muted">· {list.length} kirjausta</span>
            </h4>
            <ul>
              {list.map((e) => (
                <li key={e.key}>
                  <button className={e.key === current?.key ? "item active" : "item"} onClick={() => setSelected(e.key)}>
                    {e.kind === "treeni" ? (
                      <>
                        <span className="item-name">{e.workout.dayName ?? "Treeni"}</span>
                        <span className="item-meta">
                          {formatLong(e.date)} · {e.workout.setCount} sarjaa · {fmtVolume(e.workout.volume)}
                        </span>
                      </>
                    ) : e.kind === "venyttely" ? (
                      <>
                        <span className="item-name">{routineLabel({ type: e.stretch.routineType })}</span>
                        <span className="item-meta">
                          {formatLong(e.date)} · venyttely · {fmtDuration(e.stretch.durationSec)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="item-name">Kuntopiiri</span>
                        <span className="item-meta">
                          {formatLong(e.date)} · {e.circuit.roundsDone}/{e.circuit.rounds} kierrosta · {fmtDuration(e.circuit.durationSec)}
                        </span>
                      </>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </aside>
      {current?.kind === "treeni" && (
        <WorkoutDetail
          key={current.key}
          workout={current.workout}
          onChanged={onChanged}
          onDeleted={() => {
            setSelected(null);
            onChanged();
          }}
        />
      )}
      {current?.kind === "piiri" && <CircuitDetail key={current.key} circuit={current.circuit} onDeleted={() => setSelected(null)} />}
      {current?.kind === "venyttely" && <StretchDetail key={current.key} session={current.stretch} onDeleted={() => setSelected(null)} />}
    </div>
  );
}

/** Venyttelykerran tiedot historiassa. */
function StretchDetail({ session, onDeleted }: { session: StretchSession; onDeleted: () => void }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="history-detail">
      <header>
        <div>
          <h2>{routineLabel({ type: session.routineType })}</h2>
          <p className="muted">
            {formatLong(session.date)} klo {session.performedAt.slice(11, 16)} · {fmtDuration(session.durationSec)}
          </p>
        </div>
        <ConfirmButton
          question="Poistetaanko kirjaus?"
          onConfirm={() =>
            deleteStretchSession(session.id)
              .then(onDeleted)
              .catch((e) => setError(String(e?.message ?? e)))
          }
        >
          Poista
        </ConfirmButton>
      </header>
      {error && <p className="error">{error}</p>}
      <ol>
        {session.stretches.map((slug, i) => (
          <li key={`${slug}-${i}`}>{stretchBySlug(slug)?.name ?? slug}</li>
        ))}
      </ol>
    </section>
  );
}

/** Kuntopiirin tiedot historiassa. */
function CircuitDetail({ circuit, onDeleted }: { circuit: CircuitSession; onDeleted: () => void }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="history-detail">
      <header>
        <div>
          <h2>Kuntopiiri</h2>
          <p className="muted">
            {formatLong(circuit.date)} klo {circuit.performedAt.slice(11, 16)} · {fmtDuration(circuit.durationSec)} · {LEVEL_INFO[circuit.level]?.label ?? circuit.level}
          </p>
          <p className="muted">
            {circuit.roundsDone}/{circuit.rounds} kierrosta · {circuit.intervalsDone} työjaksoa · {circuit.workSec} s työ / {circuit.restSec} s lepo
          </p>
        </div>
        <ConfirmButton
          question="Poistetaanko kuntopiiri pysyvästi?"
          onConfirm={() =>
            deleteCircuitSession(circuit.id)
              .then(onDeleted)
              .catch((e) => setError(String(e?.message ?? e)))
          }
        >
          Poista piiri
        </ConfirmButton>
      </header>
      {error && <p className="error">{error}</p>}
      <ol className="circuit-stations">
        {circuit.exercises.map((slug) => (
          <li key={slug}>
            <ExerciseLink slug={slug} />
          </li>
        ))}
      </ol>
      <p className="muted small">Kuntopiiri ei vaikuta voimaliikkeiden painoihin eikä ohjelman etenemiseen.</p>
    </section>
  );
}

function WorkoutDetail({ workout, onChanged, onDeleted }: { workout: WorkoutSummary; onChanged: () => void; onDeleted: () => void }) {
  const [sets, setSets] = useState<WorkoutSet[]>([]);
  const [notes, setNotes] = useState(workout.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const feels = useAsync(useCallback(() => workoutFeels(workout.id), [workout.id]));
  const load = useCallback(() => getWorkoutSets(workout.id).then(setSets).catch((e) => setError(String(e))), [workout.id]);
  useEffect(() => {
    load();
  }, [load]);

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
          {(workout.sleep || workout.energy || workout.deload || workout.shortened) && (
            <p className="muted">
              {[
                workout.sleep && `Uni: ${READINESS_LABEL[workout.sleep].toLowerCase()}`,
                workout.energy && `energia: ${READINESS_LABEL[workout.energy].toLowerCase()}`,
                workout.deload && "kevennysviikko",
                workout.shortened && "lyhennetty treeni",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        <ConfirmButton question="Poistetaanko treeni pysyvästi?" onConfirm={() => deleteWorkout(workout.id).then(onDeleted)}>
          Poista treeni
        </ConfirmButton>
      </header>
      {error && <p className="error">{error}</p>}

      {groups.map(([slug, list]) => {
        const weighted = isWeighted(slug);
        return (
          <div key={slug} className="session-ex">
            <h3>
              <ExerciseLink slug={slug} />
              {feels.data?.get(slug) && <span className="feel-tag">{FEEL_LABEL[feels.data.get(slug)!]}</span>}
            </h3>
            <table className="sets">
              <thead>
                <tr>
                  <th>Sarja</th>
                  {weighted && <th>kg</th>}
                  <th>{isTimed(slug) ? "s" : "toistot"}</th>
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
