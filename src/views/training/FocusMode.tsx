import { useEffect, useRef, useState } from "react";
import ExerciseViewer from "../../components/ExerciseViewer";
import { ANIMATIONS } from "../../anim/animations";
import { exerciseBySlug, metaFor } from "../../training/meta";
import { availableWeights, nextWeightDown, nextWeightUp, type Inventory } from "../../training/inventory";
import { dumbbellSetup } from "../../training/adjust";
import { fmtNum, fmtRange } from "../../training/format";
import type { WorkoutDraft } from "../../training/session";
import { exerciseName } from "./shared";
import { RestTimer, type RestState } from "./rest";
import { FEELS, FEEL_LABEL } from "../../training/prefs";
import { exerciseCue, hush, say, setCue } from "../../voice";
import Metronome from "./Metronome";

/** Nykyinen sarja: ensin tekemättömät lämmittelysarjat, sitten työsarjat. */
function currentSet(draft: WorkoutDraft, ei: number): { warmup: boolean; si: number } | null {
  const ex = draft.exercises[ei];
  if (!ex) return null;
  const wi = (ex.warmups ?? []).findIndex((r) => !r.done);
  if (wi >= 0) return { warmup: true, si: wi };
  const si = ex.rows.findIndex((r) => !r.done);
  return si >= 0 ? { warmup: false, si } : null;
}

const firstOpen = (draft: WorkoutDraft, from = 0) => {
  for (let i = from; i < draft.exercises.length; i++) if (currentSet(draft, i)) return i;
  return -1;
};

/**
 * Treenitila koneen ääressä (#43): koko ikkuna, iso teksti ja näppäinkomennot, jotta treeniä voi
 * seurata metrin–kahden päästä. Välilyönti = sarja tehty, nuolet = toistot/paino, Enter = seuraava liike.
 */
export default function FocusMode({
  draft,
  inventory,
  rest,
  onRest,
  onUpdate,
  onDone,
  onExit,
}: {
  draft: WorkoutDraft;
  inventory: Inventory | null;
  rest: RestState;
  onRest: (endsAt: number | null, total: number) => void;
  onUpdate: (fn: (d: WorkoutDraft) => void) => void;
  /** Merkitsee työsarjan tehdyksi (käynnistää lepoajastimen). */
  onDone: (ei: number, si: number) => void;
  onExit: () => void;
}) {
  const [ei, setEi] = useState(() => Math.max(0, firstOpen(draft)));
  const [metronome, setMetronome] = useState(false);
  const ex = draft.exercises[ei];
  const cur = currentSet(draft, ei);
  const row = cur ? (cur.warmup ? ex.warmups![cur.si] : ex.rows[cur.si]) : null;
  const m = ex ? metaFor(ex.slug) : null;
  const weighted = m?.load !== "kehonpaino";
  const timed = m?.unit === "sekunnit";
  const allDone = firstOpen(draft) < 0;

  // Kun liikkeen sarjat on tehty ja tuntuma valittu, siirrytään seuraavaan avoimeen liikkeeseen.
  // Ilman tuntumaa odotetaan Enteriä, jotta tuntuman ehtii valita.
  useEffect(() => {
    if (!cur && ex?.feel) {
      const next = firstOpen(draft, ei + 1);
      if (next >= 0) setEi(next);
    }
  }, [cur, draft, ei, ex?.feel]);

  // Ääniohjaus (#88): uuden liikkeen nimi ja ensimmäinen sarja. Seuraavat sarjat sanotaan levon lopussa.
  const cue =
    ex && cur && row
      ? setCue({
          setNo: cur.si + 1,
          total: cur.warmup ? ex.warmups!.length : ex.rows.length,
          warmup: cur.warmup,
          reps: row.reps,
          timed,
          weightKg: weighted ? row.weightKg : null,
        })
      : undefined;
  const announced = useRef<number | null>(null);
  useEffect(() => {
    if (!ex || announced.current === ei) return;
    announced.current = ei;
    say(`${exerciseCue(exerciseName(ex.slug), ex.rows.length)} ${rest.endsAt ? "" : (cue ?? "")}`.trim(), true);
  }, [ei, ex, cue, rest.endsAt]);
  useEffect(() => hush, []);

  // Metronomi pysähtyy, kun sarja merkitään tehdyksi tai liike vaihtuu.
  useEffect(() => setMetronome(false), [ei]);

  const markDone = () => {
    setMetronome(false);
    if (!cur) return;
    if (cur.warmup) onUpdate((d) => void (d.exercises[ei].warmups![cur.si].done = true));
    else onDone(ei, cur.si);
  };

  const changeReps = (delta: number) => {
    if (!cur) return;
    const step = timed ? 5 : 1;
    onUpdate((d) => {
      const r = cur.warmup ? d.exercises[ei].warmups![cur.si] : d.exercises[ei].rows[cur.si];
      r.reps = Math.max(0, (r.reps ?? 0) + delta * step);
    });
  };

  const changeWeight = (dir: 1 | -1) => {
    if (!cur || !weighted || !m) return;
    const own = inventory ? availableWeights(m.load, inventory) : null;
    onUpdate((d) => {
      const e = d.exercises[ei];
      const r = cur.warmup ? e.warmups![cur.si] : e.rows[cur.si];
      const w = r.weightKg ?? 0;
      const next = own ? (dir > 0 ? nextWeightUp(own, w) : nextWeightDown(own, w)) : Math.max(0, w + dir * (m.step || 1));
      if (next === null) return;
      // Työsarjoissa muutos koskee myös loppuja tekemättömiä sarjoja.
      if (cur.warmup) r.weightKg = next;
      else e.rows.forEach((x, i) => i >= cur.si && !x.done && (x.weightKg = next));
    });
  };

  const nextExercise = () => {
    const next = firstOpen(draft, ei + 1);
    setEi(next >= 0 ? next : Math.min(ei + 1, draft.exercises.length - 1));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      const actions: Record<string, () => void> = {
        " ": markDone,
        ArrowUp: () => changeReps(1),
        ArrowDown: () => changeReps(-1),
        ArrowRight: () => changeWeight(1),
        ArrowLeft: () => changeWeight(-1),
        Enter: nextExercise,
        Escape: onExit,
        t: () => setMetronome((on) => !on),
        T: () => setMetronome((on) => !on),
      };
      // Tuntuma (#45) numeroilla 1–3, kun liikkeen sarjat on tehty.
      FEELS.forEach((f, i) => (actions[String(i + 1)] = () => ex.rows.every((r) => r.done) && onUpdate((d) => void (d.exercises[ei].feel = f))));
      const action = actions[e.key];
      if (action) {
        e.preventDefault();
        action();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!ex) return null;
  const info = exerciseBySlug(ex.slug);
  const setup = weighted && row ? dumbbellSetup(ex.slug, row.weightKg, inventory) : null;
  const doneCount = ex.rows.filter((r) => r.done).length;

  return (
    <div className="focus" role="dialog" aria-label="Treenitila">
      <header className="focus-head">
        <span className="muted">
          Liike {ei + 1}/{draft.exercises.length} · {draft.dayName}
        </span>
        <button className="btn" onClick={onExit}>
          Poistu treenitilasta (Esc)
        </button>
      </header>
      <div className="focus-body">
        <div className="focus-viewer">{info && <ExerciseViewer animation={ANIMATIONS[info.animation]} />}</div>
        <div className="focus-panel">
          <h2 className="focus-name">{exerciseName(ex.slug)}</h2>
          <p className="muted">
            {ex.rows.length} × {fmtRange(ex.slug, ex.repsMin, ex.repsMax)}
          </p>
          {allDone ? (
            <p className="focus-set">Kaikki sarjat tehty 💪</p>
          ) : !cur ? (
            <p className="focus-set">Liike valmis. Valitse tuntuma (1–3) tai Enter = seuraava liike.</p>
          ) : (
            <>
              <p className="focus-set">
                {cur.warmup ? `Lämmittely ${cur.si + 1}/${ex.warmups!.length}` : `Sarja ${cur.si + 1}/${ex.rows.length}`}
              </p>
              <div className="focus-values">
                <div className="focus-value">
                  <button className="btn" onClick={() => changeReps(-1)} aria-label="Vähemmän">
                    −
                  </button>
                  <span className="big-num">{row?.reps ?? "–"}</span>
                  <button className="btn" onClick={() => changeReps(1)} aria-label="Enemmän">
                    +
                  </button>
                  <span className="unit">{timed ? "s" : "toistoa"} (↑ ↓)</span>
                </div>
                {weighted && (
                  <div className="focus-value">
                    <button className="btn" onClick={() => changeWeight(-1)} aria-label="Kevyempi">
                      −
                    </button>
                    <span className="big-num">{row?.weightKg ? fmtNum(row.weightKg, 2) : "–"}</span>
                    <button className="btn" onClick={() => changeWeight(1)} aria-label="Raskaampi">
                      +
                    </button>
                    <span className="unit">kg (← →)</span>
                  </div>
                )}
              </div>
              {setup && <p className="focus-setup">{setup}</p>}
              <Metronome tempo={ex.tempo} running={metronome} onToggle={() => setMetronome((on) => !on)} />
              <button className="btn primary big focus-done" onClick={markDone}>
                ✓ Sarja tehty (välilyönti)
              </button>
            </>
          )}
          {ex.rows.every((r) => r.done) && (
            <div className="feel row">
              <span>Miltä tuntui?</span>
              {FEELS.map((f, i) => (
                <button key={f} className={ex.feel === f ? "chip active" : "chip"} onClick={() => onUpdate((d) => void (d.exercises[ei].feel = f))}>
                  {FEEL_LABEL[f]} ({i + 1})
                </button>
              ))}
            </div>
          )}
          <p className="sub">
            {ex.note} · Tehty {doneCount}/{ex.rows.length}
          </p>
          <button className="btn" onClick={nextExercise} disabled={ei >= draft.exercises.length - 1}>
            Seuraava liike (Enter)
          </button>
        </div>
      </div>
      <RestTimer rest={rest} onChange={onRest} big nextCue={cue} />
    </div>
  );
}
