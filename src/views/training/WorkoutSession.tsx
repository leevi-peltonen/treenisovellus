import { useEffect, useRef, useState } from "react";
import { isTimed, isWeighted, unitLabel } from "../../training/meta";
import { fmtClock, fmtKg, fmtRange, fmtRest, fmtSets, fmtVolume } from "../../training/format";
import { allSets, saveWorkout } from "../../training/repo";
import { findNewRecords, setVolume, type NewRecord } from "../../training/stats";
import { nowLocalTimestamp } from "../../training/dates";
import { saveDraft, type WorkoutDraft } from "../../training/session";
import { AdviceBadge, ConfirmButton, ExerciseLink, NumInput, exerciseName } from "./shared";
import { PostWorkoutStretch } from "../stretching/StretchTodayCard";
import { muscleGroupsOf } from "../../stretching/today";

const REST_KEY = "treeni.restEndsAt";

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch {
    /* ääni ei ole käytettävissä */
  }
}

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Lepoajastin: käynnistyy kun sarja merkitään tehdyksi, piippaa kun lepo päättyy. */
function RestTimer({ endsAt, total, onChange }: { endsAt: number | null; total: number; onChange: (endsAt: number | null, total: number) => void }) {
  const now = useNow(250);
  const beeped = useRef<number | null>(null);
  const left = endsAt ? Math.ceil((endsAt - now) / 1000) : 0;
  useEffect(() => {
    if (endsAt && left <= 0 && beeped.current !== endsAt) {
      beeped.current = endsAt;
      beep();
    }
  }, [endsAt, left]);
  if (!endsAt) return null;
  const over = left <= 0;
  return (
    <div className={over ? "rest-timer over" : "rest-timer"} role="timer">
      <div className="rest-bar" style={{ width: `${over ? 100 : Math.max(0, 100 - (left / total) * 100)}%` }} />
      <span className="rest-label">{over ? "Lepo ohi, seuraava sarja!" : "Lepo"}</span>
      <span className="rest-clock">{over ? fmtClock(-left) : fmtClock(left)}</span>
      {!over && (
        <>
          <button className="btn" onClick={() => onChange(endsAt - 15_000, total)}>
            −15 s
          </button>
          <button className="btn" onClick={() => onChange(endsAt + 15_000, total + 15)}>
            +15 s
          </button>
        </>
      )}
      <button className="btn" onClick={() => onChange(null, total)}>
        {over ? "Sulje" : "Ohita"}
      </button>
    </div>
  );
}

interface Result {
  durationSec: number;
  sets: number;
  volume: number;
  records: NewRecord[];
}

export default function WorkoutSession({
  draft,
  onChange,
  onClose,
}: {
  draft: WorkoutDraft;
  onChange: (d: WorkoutDraft | null) => void;
  onClose: () => void;
}) {
  const now = useNow();
  const [rest, setRest] = useState<{ endsAt: number | null; total: number }>(() => {
    const saved = Number(localStorage.getItem(REST_KEY));
    return { endsAt: saved > Date.now() - 60_000 ? saved : null, total: 90 };
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const update = (fn: (d: WorkoutDraft) => void) => {
    const copy: WorkoutDraft = structuredClone(draft);
    fn(copy);
    saveDraft(copy);
    onChange(copy);
  };
  const setRestTimer = (endsAt: number | null, total: number) => {
    setRest({ endsAt, total });
    if (endsAt) localStorage.setItem(REST_KEY, String(endsAt));
    else localStorage.removeItem(REST_KEY);
  };

  const toggleDone = (ei: number, si: number) => {
    const row = draft.exercises[ei].rows[si];
    const becomesDone = !row.done;
    update((d) => {
      d.exercises[ei].rows[si].done = becomesDone;
    });
    if (becomesDone) {
      const ex = draft.exercises[ei];
      const isLastSetOfLast = ei === draft.exercises.length - 1 && ex.rows.every((r, i) => i === si || r.done);
      if (!isLastSetOfLast) setRestTimer(Date.now() + ex.restSec * 1000, ex.restSec);
    }
  };

  const doneSets = draft.exercises.flatMap((e) =>
    e.rows.filter((r) => r.done && (r.reps ?? 0) > 0).map((r) => ({ slug: e.slug, reps: r.reps!, weightKg: r.weightKg })),
  );
  const totalSets = draft.exercises.reduce((n, e) => n + e.rows.length, 0);
  const elapsed = Math.floor((now - draft.startedAt) / 1000);

  async function finish() {
    setSaving(true);
    setError(null);
    try {
      const before = await allSets();
      const performedAt = nowLocalTimestamp();
      const id = await saveWorkout({
        programId: draft.programId,
        dayId: draft.dayId,
        dayName: draft.dayName,
        notes: draft.notes,
        durationSec: elapsed,
        performedAt,
        sets: doneSets,
      });
      const current = doneSets.map((s) => ({ ...s, workoutId: id, date: performedAt.slice(0, 10) }));
      setResult({
        durationSec: elapsed,
        sets: doneSets.length,
        volume: doneSets.reduce((n, s) => n + setVolume(s), 0),
        records: findNewRecords(before, current),
      });
      setRestTimer(null, 90);
      saveDraft(null);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    saveDraft(null);
    setRestTimer(null, 90);
    onChange(null);
    onClose();
  }

  if (result)
    return (
      <div className="session-done">
        <h2>Treeni tallennettu 💪</h2>
        <p>
          {draft.dayName}: {result.sets} sarjaa · {fmtVolume(result.volume)} · {Math.round(result.durationSec / 60)} min
        </p>
        {result.records.length > 0 && (
          <div className="records">
            <h3>🏆 Uudet ennätykset</h3>
            <ul>
              {result.records.map((r) => (
                <li key={r.slug}>
                  <strong>{exerciseName(r.slug)}</strong>:{" "}
                  {r.kind === "paino"
                    ? `${fmtKg(r.value)} (aiempi ${fmtKg(r.previous)})`
                    : r.kind === "1rm"
                      ? `arvioitu maksimi ${fmtKg(r.value)} (aiempi ${fmtKg(r.previous)})`
                      : `${r.value} ${unitLabel(r.slug)} (aiempi ${r.previous})`}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="muted">Seuraavan kerran painot ja toistot lasketaan näiden tulosten perusteella.</p>
        <PostWorkoutStretch muscleGroups={muscleGroupsOf(draft.exercises.map((e) => e.slug))} />{" "}
        <button
          className="btn primary"
          onClick={() => {
            onChange(null);
            onClose();
          }}
        >
          Valmis
        </button>
      </div>
    );

  return (
    <div className="session">
      <header className="session-head">
        <div>
          <p className="eyebrow">Treeni käynnissä · {fmtClock(elapsed)}</p>
          <h2>{draft.dayName}</h2>
        </div>
        <span className="muted">
          {draft.exercises.reduce((n, e) => n + e.rows.filter((r) => r.done).length, 0)}/{totalSets} sarjaa
        </span>
      </header>

      {draft.exercises.map((ex, ei) => {
        const weighted = isWeighted(ex.slug);
        const unit = isTimed(ex.slug) ? "s" : "toistot";
        return (
          <section key={`${ex.slug}-${ei}`} className="session-ex">
            <header>
              <h3>
                <ExerciseLink slug={ex.slug} />
              </h3>
              <span className="muted">
                {ex.rows.length} × {fmtRange(ex.slug, ex.repsMin, ex.repsMax)} · lepo {fmtRest(ex.restSec)}
              </span>
              <AdviceBadge advice={ex.advice} note={ex.note} />
            </header>
            <p className="sub">
              {ex.note}
              {ex.previous && <> · Viimeksi: {fmtSets(ex.slug, ex.previous)}</>}
            </p>
            <table className="sets">
              <thead>
                <tr>
                  <th>Sarja</th>
                  {weighted && <th>kg</th>}
                  <th>{unit}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {ex.rows.map((r, si) => (
                  <tr key={si} className={r.done ? "done" : ""}>
                    <td>{si + 1}</td>
                    {weighted && (
                      <td>
                        <NumInput
                          value={r.weightKg}
                          onCommit={(n) => update((d) => void (d.exercises[ei].rows[si].weightKg = n))}
                          label={`Sarja ${si + 1} paino`}
                        />
                      </td>
                    )}
                    <td>
                      <NumInput
                        value={r.reps}
                        onCommit={(n) => update((d) => void (d.exercises[ei].rows[si].reps = n === null ? null : Math.round(n)))}
                        label={`Sarja ${si + 1} ${unit}`}
                      />
                    </td>
                    <td>
                      <button className={r.done ? "check on" : "check"} onClick={() => toggleDone(ei, si)} aria-label="Merkitse tehdyksi">
                        ✓
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row small">
              <button
                className="btn"
                onClick={() =>
                  update((d) => {
                    const rows = d.exercises[ei].rows;
                    const lastRow = rows[rows.length - 1] ?? { reps: ex.repsMin, weightKg: null };
                    rows.push({ reps: lastRow.reps, weightKg: lastRow.weightKg, done: false });
                  })
                }
              >
                + Sarja
              </button>
              {ex.rows.length > 1 && (
                <button className="btn" onClick={() => update((d) => void d.exercises[ei].rows.pop())}>
                  − Sarja
                </button>
              )}
            </div>
          </section>
        );
      })}

      <section className="session-ex">
        <h3>Muistiinpano</h3>
        <textarea
          value={draft.notes}
          placeholder="Miltä treeni tuntui? Kipuja, unet, energia…"
          onChange={(e) => update((d) => void (d.notes = e.target.value))}
        />
      </section>

      {error && <p className="error">{error}</p>}
      <div className="row session-actions">
        <button className="btn primary big" onClick={finish} disabled={saving || doneSets.length === 0}>
          {saving ? "Tallennetaan…" : `Lopeta ja tallenna (${doneSets.length} sarjaa)`}
        </button>
        <button className="btn" onClick={onClose}>
          Pienennä
        </button>
        <ConfirmButton question="Hylätäänkö treeni?" onConfirm={discard}>
          Hylkää treeni
        </ConfirmButton>
      </div>

      <RestTimer endsAt={rest.endsAt} total={rest.total} onChange={setRestTimer} />
    </div>
  );
}
