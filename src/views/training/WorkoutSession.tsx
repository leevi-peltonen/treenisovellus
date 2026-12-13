import { useState } from "react";
import { isTimed, isWeighted, unitLabel } from "../../training/meta";
import { fmtClock, fmtKg, fmtRange, fmtRest, fmtSets, fmtVolume } from "../../training/format";
import { allSets, getInventory, saveWorkout } from "../../training/repo";
import { findNewRecords, setVolume, type NewRecord } from "../../training/stats";
import { nowLocalTimestamp } from "../../training/dates";
import { saveDraft, swapExercise, type WorkoutDraft } from "../../training/session";
import { alternativesFor } from "../../training/generator";
import { dumbbellSetup } from "../../training/adjust";
import { AdviceBadge, ConfirmButton, ExerciseLink, NumInput, PostureTag, exerciseName, useAsync } from "./shared";
import { RestTimer, useNow, useRestState } from "./rest";
import FocusMode from "./FocusMode";
import { AVOID_KINDS, AVOID_LABEL, FEELS, FEEL_LABEL, saveFeels, setAvoided, type AvoidKind, type Feel } from "../../training/prefs";
import { goalText, markAchievedGoals, type Goal } from "../../training/goals";
import { PostWorkoutStretch } from "../stretching/StretchTodayCard";
import { muscleGroupsOf } from "../../stretching/today";

interface Result {
  durationSec: number;
  sets: number;
  volume: number;
  records: NewRecord[];
  goals: Goal[];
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
  const [rest, setRestTimer] = useRestState();
  const [focus, setFocus] = useState(false);
  const [swapping, setSwapping] = useState<number | null>(null);
  const [marked, setMarked] = useState<Record<string, AvoidKind>>({});
  const inventory = useAsync(getInventory);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const update = (fn: (d: WorkoutDraft) => void) => {
    const copy: WorkoutDraft = structuredClone(draft);
    fn(copy);
    saveDraft(copy);
    onChange(copy);
  };
  async function markAvoided(slug: string, kind: AvoidKind) {
    try {
      await setAvoided(slug, kind);
      setMarked((m) => ({ ...m, [slug]: kind }));
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }

  const setFeel = (ei: number, feel: Feel) => update((d) => void (d.exercises[ei].feel = d.exercises[ei].feel === feel ? undefined : feel));

  async function swap(ei: number, slug: string) {
    setSwapping(null);
    try {
      const next = await swapExercise(draft, ei, slug);
      saveDraft(next);
      onChange(next);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }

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
        deload: draft.deload,
        shortened: draft.shortened,
        sleep: draft.readiness?.sleep ?? null,
        energy: draft.readiness?.energy ?? null,
      });
      const feels = Object.fromEntries(draft.exercises.filter((e) => e.feel).map((e) => [e.slug, e.feel!]));
      if (Object.keys(feels).length) await saveFeels(id, feels);
      const current = doneSets.map((s) => ({ ...s, workoutId: id, date: performedAt.slice(0, 10) }));
      const goals = await markAchievedGoals(doneSets, performedAt.slice(0, 10));
      setResult({
        durationSec: elapsed,
        sets: doneSets.length,
        volume: doneSets.reduce((n, s) => n + setVolume(s), 0),
        records: findNewRecords(before, current),
        goals,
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
        {result.goals.length > 0 && (
          <div className="records">
            <h3>🎯 Tavoite saavutettu</h3>
            <ul>
              {result.goals.map((g) => (
                <li key={g.id}>
                  <strong>{exerciseName(g.slug)}</strong>: {goalText(g)}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="muted">Seuraavan kerran painot ja toistot lasketaan näiden tulosten perusteella.</p>
        <div className="row">
          <button
            className="btn primary big"
            onClick={() => {
              onChange(null);
              onClose();
            }}
          >
            Valmis
          </button>
          <PostWorkoutStretch muscleGroups={muscleGroupsOf(draft.exercises.map((e) => e.slug))} />
        </div>
      </div>
    );

  return (
    <div className="session">
      <header className="session-head">
        <div>
          <p className="eyebrow">Treeni käynnissä · {fmtClock(elapsed)}</p>
          <h2>{draft.dayName}</h2>
          {(draft.deload || draft.shortened) && (
            <p className="muted">
              {[draft.deload && "Kevennysviikko", draft.shortened && `Lyhennetty ${draft.budgetMin} minuuttiin`].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
        <div className="row">
          <span className="muted">
            {doneSets.length}/{totalSets} sarjaa
          </span>
          <button className="btn" onClick={() => setFocus(true)} title="Iso näkymä ja näppäinkomennot">
            ⛶ Treenitila
          </button>
          {/* Tallennus on myös yläpalkissa, jotta pitkää treeniä ei tarvitse vierittää loppuun. */}
          <button className="btn primary" onClick={finish} disabled={saving || doneSets.length === 0} title="Lopeta treeni ja tallenna tehdyt sarjat">
            Tallenna
          </button>
        </div>
        <div className="session-progress" aria-hidden="true">
          <span style={{ width: `${totalSets ? (doneSets.length / totalSets) * 100 : 0}%` }} />
        </div>
      </header>

      {draft.exercises.map((ex, ei) => {
        const weighted = isWeighted(ex.slug);
        const unit = isTimed(ex.slug) ? "s" : "toistot";
        return (
          <section key={`${ex.slug}-${ei}`} className="session-ex">
            <header>
              <h3>
                <ExerciseLink slug={ex.slug} />
                {ex.originalSlug && <span className="muted swapped"> (tänään {exerciseName(ex.originalSlug)} tilalla)</span>}
                {ex.posture && <> <PostureTag /></>}
              </h3>
              <span className="muted">
                {ex.rows.length} × {fmtRange(ex.slug, ex.repsMin, ex.repsMax)} · lepo {fmtRest(ex.restSec)}
              </span>
              <AdviceBadge advice={ex.advice} note={ex.note} />
              <button className="btn small-btn" onClick={() => setSwapping(swapping === ei ? null : ei)}>
                Vaihda tänään
              </button>
            </header>
            {swapping === ei && (
              <>
                <SwapPicker slug={ex.originalSlug ?? ex.slug} current={ex.slug} equipment={inventory.data?.items ?? []} onPick={(slug) => swap(ei, slug)} />
                <div className="swap-picker">
                  <span className="muted">Jätä pois uusista ohjelmista:</span>
                  {AVOID_KINDS.map((k) => (
                    <button key={k} className={marked[ex.slug] === k ? "chip active" : "chip"} onClick={() => markAvoided(ex.slug, k)}>
                      {AVOID_LABEL[k]}
                    </button>
                  ))}
                  {marked[ex.slug] && <span className="hint-text">Merkitty. Uudet ohjelmat valitsevat tilalle toisen liikkeen.</span>}
                </div>
              </>
            )}
            <p className="sub">
              {ex.note}
              {ex.previous && <> · Viimeksi: {fmtSets(ex.slug, ex.previous)}</>}
            </p>
            {weighted && (() => {
              const next = ex.rows.find((r) => !r.done) ?? ex.rows[0];
              const setup = dumbbellSetup(ex.slug, next?.weightKg ?? null, inventory.data);
              return setup && <p className="sub setup">{setup}</p>;
            })()}
            <table className="sets">
              <thead>
                <tr>
                  <th>Sarja</th>
                  {weighted && <th>kg</th>}
                  <th>{unit}</th>
                  <th>Tehty</th>
                </tr>
              </thead>
              <tbody>
                {(ex.warmups ?? []).map((r, wi) => (
                  <tr key={`w${wi}`} className={r.done ? "done warmup" : "warmup"}>
                    <td title="Lämmittelysarja: ei tallennu eikä vaikuta progressioon">L{wi + 1}</td>
                    {weighted && <td>{fmtKg(r.weightKg)}</td>}
                    <td>{r.reps}</td>
                    <td>
                      <button
                        className={r.done ? "check on" : "check"}
                        onClick={() => update((d) => void (d.exercises[ei].warmups![wi].done = !r.done))}
                        aria-label="Merkitse lämmittely tehdyksi"
                      >
                        ✓
                      </button>
                    </td>
                  </tr>
                ))}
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
            {ex.rows.length > 0 && ex.rows.every((r) => r.done) && (
              <div className="feel row">
                <span className="muted">Miltä tuntui?</span>
                {FEELS.map((f) => (
                  <button key={f} className={ex.feel === f ? "chip active" : "chip"} onClick={() => setFeel(ei, f)}>
                    {FEEL_LABEL[f]}
                  </button>
                ))}
              </div>
            )}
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

      {/* Treenitilassa ajastin näkyy (ja piippaa) vain siellä. */}
      {!focus && <RestTimer rest={rest} onChange={setRestTimer} />}
      {focus && (
        <FocusMode
          draft={draft}
          inventory={inventory.data}
          rest={rest}
          onRest={setRestTimer}
          onUpdate={update}
          onDone={(ei, si) => !draft.exercises[ei].rows[si].done && toggleDone(ei, si)}
          onExit={() => setFocus(false)}
        />
      )}
    </div>
  );
}

/** Saman liikemallin vaihtoehdot omilla välineillä (#41). */
function SwapPicker({ slug, current, equipment, onPick }: { slug: string; current: string; equipment: string[]; onPick: (slug: string) => void }) {
  const options = [slug, ...alternativesFor(slug, equipment)].filter((s) => s !== current);
  return (
    <div className="swap-picker">
      <span className="muted">Vaihda vain tähän treeniin (ohjelma ei muutu):</span>
      {options.length === 0 && <span className="muted">Ei vaihtoehtoja omilla välineillä.</span>}
      {options.map((s) => (
        <button key={s} className="chip" onClick={() => onPick(s)}>
          {s === slug ? `↩ ${exerciseName(s)} (ohjelman liike)` : exerciseName(s)}
        </button>
      ))}
    </div>
  );
}
