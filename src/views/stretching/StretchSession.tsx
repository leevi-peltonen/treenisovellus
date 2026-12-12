import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExerciseScene } from "../../anim/scene";
import { STRETCH_ANIMATIONS } from "../../anim/stretchAnimations";
import { holdPose } from "../../anim/hold";
import type { Routine } from "../../stretching/generator";
import { buildSteps, countsAsDone, remainingSeconds, stepPhase, stepSeconds, summarize, type SessionStep } from "../../stretching/session";
import { doneBeep, setSoundEnabled, sideBeep, soundEnabled, startBeep } from "../../stretching/sound";
import { saveStretchSession } from "../../stretching/repo";
import { fmtClock } from "../../training/format";
import { formatDose } from "../../data/stretches";
import { ROUTINE_INFO } from "../../stretching/generator";
import { hush, say, SIDE_SWITCH, STRETCH_DONE, stretchCue } from "../../voice";
import "./stretching.css";

type Status = "kaynnissa" | "valmis" | "lopetettu";

const SIDE_LABEL = { vasen: "Vasen", oikea: "Oikea" } as const;

/** Rutiinin nimi näkymiin. */
export function routineLabel(r: Pick<Routine, "type">): string {
  return r.type === "yksittainen" ? "Kokeilu" : ROUTINE_INFO[r.type].label;
}

/**
 * Ohjattu venyttely koko ikkunassa: animaatio, ajastin, puolen vaihto ja automaattinen
 * eteneminen. Näppäimet: välilyönti = tauko/jatka, → = ohita, ← = edellinen, Esc = lopeta.
 */
export default function StretchSession({ routine, onClose }: { routine: Routine; onClose: (logged: boolean) => void }) {
  const steps = useMemo(() => buildSteps(routine.items), [routine]);
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ExerciseScene | null>(null);
  const loaded = useRef<string>("");

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState<Status>("kaynnissa");
  const [sound, setSound] = useState(soundEnabled);
  const [saved, setSaved] = useState<"ei" | "tallennettu" | "virhe">("ei");
  const [, setTick] = useState(0);

  // Ajanotto refeissä, jotta animaatiosilmukka ei aiheuta turhia renderöintejä.
  const stepStart = useRef(performance.now());
  const pausedAt = useRef<number | null>(null);
  const sessionStart = useRef(performance.now());
  const pausedTotal = useRef(0);
  const indexRef = useRef(0);
  const started = useRef(false);
  const done = useRef(new Set<number>());

  const elapsed = () => ((pausedAt.current ?? performance.now()) - stepStart.current) / 1000;
  const activeSeconds = () => ((pausedAt.current ?? performance.now()) - sessionStart.current - pausedTotal.current) / 1000;

  const goTo = useCallback(
    (i: number) => {
      const cur = steps[indexRef.current];
      if (cur && countsAsDone(cur, elapsed())) done.current.add(indexRef.current);
      if (i >= steps.length) {
        setStatus("valmis");
        return;
      }
      const next = Math.max(0, i);
      indexRef.current = next;
      started.current = false;
      stepStart.current = pausedAt.current ?? performance.now();
      setIndex(next);
    },
    [steps],
  );

  // Ääniohjaus (#88): venytyksen nimi siirtymän alussa, puolen vaihto ja loppu.
  useEffect(() => {
    if (status === "valmis") {
      say(STRETCH_DONE, true);
      return;
    }
    if (status !== "kaynnissa") return;
    const step = steps[index];
    if (!step) return;
    const prev = steps[index - 1];
    if (prev && prev.slug === step.slug && step.side) say(`${SIDE_SWITCH} ${SIDE_LABEL[step.side]} puoli.`, true);
    else say(stretchCue({ name: step.stretch.name, side: step.side, seconds: step.active, reps: step.reps }), true);
  }, [index, status, steps]);
  useEffect(() => hush, []);

  // Taukomuistutus ei keskeytä käynnissä olevaa venyttelyä.
  useEffect(() => {
    document.body.dataset.stretching = "1";
    return () => {
      delete document.body.dataset.stretching;
    };
  }, []);

  // 3D-näkymä
  useEffect(() => {
    if (!hostRef.current) return;
    try {
      const scene = new ExerciseScene(hostRef.current);
      scene.playing = false;
      sceneRef.current = scene;
    } catch (e) {
      console.error(e);
    }
    return () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Animaatio- ja ajastinsilmukka
  useEffect(() => {
    if (status !== "kaynnissa") return;
    let frame = 0;
    let lastTick = -1;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const i = indexRef.current;
      const step = steps[i];
      if (!step) return;
      const t = elapsed();
      if (!started.current && t >= step.transition) {
        started.current = true;
        startBeep();
      }
      if (t >= stepSeconds(step)) {
        const next = steps[i + 1];
        if (next && next.slug === step.slug) sideBeep();
        else doneBeep();
        goTo(i + 1);
        return;
      }
      drive(step, steps[i - 1], t);
      const tick = Math.floor(t * 4);
      if (tick !== lastTick) {
        lastTick = tick;
        setTick(tick);
      }
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [status, steps, goTo]);

  /** Asettaa hahmon asentoon: edellisen venytyksen paluu, siirtymä asentoon, pito tai toistot. */
  function drive(step: SessionStep, prev: SessionStep | undefined, t: number) {
    const scene = sceneRef.current;
    if (!scene) return;
    const load = (s: SessionStep) => {
      const key = `${s.slug}:${s.side}`;
      if (loaded.current === key) return;
      const sameStretch = loaded.current.startsWith(`${s.slug}:`);
      scene.setAnimation(STRETCH_ANIMATIONS[s.stretch.animation], { mirror: s.side === "oikea", keepCamera: sameStretch });
      loaded.current = key;
    };
    const prevAnim = prev ? STRETCH_ANIMATIONS[prev.stretch.animation] : undefined;
    // Siirtymän alussa edellinen pito palaa alkuasentoon, jotta vaihto ei hyppää.
    const exitPart = prevAnim?.hold ? Math.min(1.5, (1 - prevAnim.hold[1]) * prevAnim.duration, step.transition / 2) : 0;
    if (prev && prevAnim?.hold && t < exitPart) {
      load(prev);
      const to = prevAnim.hold[1];
      scene.setPose(to + (t / exitPart) * (1 - to));
      return;
    }
    load(step);
    const anim = STRETCH_ANIMATIONS[step.stretch.animation];
    const u = t - exitPart;
    if (anim.hold) {
      const { phase, breath } = holdPose(anim, u, step.active, step.transition - exitPart);
      scene.setPose(phase, breath);
    } else {
      scene.setPose(t < step.transition ? 0 : (((t - step.transition) / step.repSeconds) % 1 + 1) % 1);
    }
  }

  const togglePause = useCallback(() => {
    if (pausedAt.current === null) {
      pausedAt.current = performance.now();
      setPaused(true);
    } else {
      const d = performance.now() - pausedAt.current;
      stepStart.current += d;
      pausedTotal.current += d;
      pausedAt.current = null;
      setPaused(false);
    }
  }, []);

  const previous = useCallback(() => {
    // Ensimmäisten sekuntien jälkeen "edellinen" aloittaa nykyisen alusta, kuten musiikkisoittimessa.
    goTo(elapsed() > 3 ? indexRef.current : indexRef.current - 1);
  }, [goTo]);

  const stop = useCallback(() => {
    if (pausedAt.current === null) pausedAt.current = performance.now();
    setStatus((s) => (s === "kaynnissa" ? "lopetettu" : s));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (status !== "kaynnissa") {
        if (e.key === "Escape") onClose(saved === "tallennettu");
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        togglePause();
      } else if (e.key === "ArrowRight") goTo(indexRef.current + 1);
      else if (e.key === "ArrowLeft") previous();
      else if (e.key === "Escape") stop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, togglePause, goTo, previous, stop, onClose, saved]);

  const save = useCallback(
    async () => {
      const sum = summarize(steps, done.current, activeSeconds());
      if (sum.stretches.length === 0) return;
      try {
        await saveStretchSession({ routineType: routine.type, durationSec: sum.durationSec, stretches: sum.stretches });
        setSaved("tallennettu");
      } catch (e) {
        console.error(e);
        setSaved("virhe");
      }
    },
    [steps, routine.type],
  );

  // Valmis rutiini kirjautuu itse.
  useEffect(() => {
    if (status === "valmis" && saved === "ei") {
      pausedAt.current ??= performance.now();
      save();
    }
  }, [status, saved, save]);

  const step = steps[index];
  const t = elapsed();
  const phase = step ? stepPhase(step, Math.min(t, stepSeconds(step))) : null;
  const itemNo = step ? step.item + 1 : routine.items.length;
  const left = step ? remainingSeconds(steps, index, t) : 0;
  const nextStep = steps.slice(index + 1).find((s) => s.item !== step?.item);

  if (status !== "kaynnissa") {
    const sum = summarize(steps, done.current, activeSeconds());
    return (
      <div className="stretch-session done" role="dialog" aria-label="Venyttely päättyi">
        <div className="stretch-summary" key="yhteenveto">
          <p className="eyebrow">{routineLabel(routine)}</p>
          <h2>{status === "valmis" && sum.stretches.length > 0 ? "Hienoa, venyttely tehty!" : "Venyttely päättyi"}</h2>
          <p>
            {sum.stretches.length}/{routine.items.length} venytystä · {fmtClock(sum.durationSec)} min
          </p>
          {saved === "tallennettu" && <p className="done-note">✓ Kirjattu tälle päivälle.</p>}
          {saved === "virhe" && <p className="error">Kirjaus epäonnistui.</p>}
          <div className="row">
            {status === "lopetettu" && saved === "ei" && sum.stretches.length > 0 && (
              <button className="btn primary" onClick={() => save()}>
                Kirjaa tehdyt venytykset
              </button>
            )}
            <button className={saved === "tallennettu" || sum.stretches.length === 0 ? "btn primary" : "btn"} onClick={() => onClose(saved === "tallennettu")} autoFocus>
              Sulje
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="stretch-session" role="dialog" aria-label="Ohjattu venyttely">
      <div className="stretch-stage" ref={hostRef} key="nayttamo" />
      <aside className="stretch-panel">
        <p className="eyebrow">
          {routineLabel(routine)} · {itemNo}/{routine.items.length} · noin {Math.max(1, Math.round(left / 60))} min jäljellä
        </p>
        <div className="stretch-progress" aria-hidden>
          <div style={{ width: `${(index / steps.length) * 100}%` }} />
        </div>
        {step && phase && (
          <>
            <h2>{step.stretch.name}</h2>
            {step.side && <span className={`side-badge ${step.side}`}>{SIDE_LABEL[step.side]} puoli</span>}
            <div className={`stretch-clock ${phase.kind}`} role="timer" aria-live="off">
              {phase.kind === "toistot" ? (
                <>
                  <span className="big">
                    {phase.rep}/{step.reps}
                  </span>
                  <span className="label">toisto</span>
                </>
              ) : (
                <>
                  <span className="big">{Math.ceil(phase.left)}</span>
                  <span className="label">{phase.kind === "siirtyma" ? "Siirry asentoon" : "s · pidä ja hengitä"}</span>
                </>
              )}
            </div>
            <p className="stretch-cue">{phase.kind === "siirtyma" ? step.stretch.steps[0] : step.stretch.tips[0]}</p>
            {step.stretch.warnings[0] && <p className="muted small">{step.stretch.warnings[0]}</p>}
          </>
        )}
        {nextStep && (
          <p className="stretch-next">
            Seuraavaksi: <strong>{nextStep.stretch.name}</strong> <span className="muted">({formatDose(nextStep.stretch, routine.items[nextStep.item].dose)})</span>
          </p>
        )}
        <div className="stretch-controls">
          <button className="btn" onClick={previous} title="Edellinen (←)">
            ⏮
          </button>
          <button className="btn primary big" onClick={togglePause} title="Tauko / jatka (välilyönti)">
            {paused ? "▶ Jatka" : "⏸ Tauko"}
          </button>
          <button className="btn" onClick={() => goTo(index + 1)} title="Ohita (→)">
            ⏭
          </button>
        </div>
        <div className="row">
          <label className="checks">
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => {
                setSoundEnabled(e.target.checked);
                setSound(e.target.checked);
              }}
            />{" "}
            Äänimerkit
          </label>
          <button className="btn" onClick={stop}>
            Lopeta (Esc)
          </button>
        </div>
        <p className="hint">Välilyönti = tauko · → ohita · ← edellinen</p>
      </aside>
    </div>
  );
}
