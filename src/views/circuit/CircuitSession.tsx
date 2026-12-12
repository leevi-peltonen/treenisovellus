import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExerciseScene } from "../../anim/scene";
import { ANIMATIONS } from "../../anim/animations";
import { exerciseBySlug } from "../../training/meta";
import type { Circuit } from "../../circuit/generator";
import { buildPhases, countsAsDone, remainingSeconds, summarizeCircuit, type CircuitPhase } from "../../circuit/session";
import { saveCircuitSession } from "../../circuit/repo";
import { setSoundEnabled, soundEnabled, tones } from "../../stretching/sound";
import { fmtClock } from "../../training/format";
import { CIRCUIT_DONE, circuitRestCue, circuitWorkCue, hush, say } from "../../voice";
import "../stretching/stretching.css";
import "./circuit.css";

type Status = "kaynnissa" | "valmis" | "lopetettu";

const PHASE_LABEL: Record<CircuitPhase["kind"], string> = {
  valmistaudu: "Valmistaudu",
  tyo: "Työ",
  lepo: "Lepo",
  kierroslepo: "Kierrostauko",
};

const nameOf = (slug: string) => exerciseBySlug(slug)?.name ?? slug;

/** Viimeisten sekuntien piippaukset ja työjakson alku (Web Audio, kuten venyttelyssä). */
const countBeep = () => tones([660]);
const workBeep = () => tones([880, 1175], 0.12);
const doneBeep = () => tones([523, 659, 784, 1047]);

/**
 * Ohjattu kuntopiiri koko ikkunassa (#90): työ/lepo-ajastin, liike 3D-hahmona (levossa
 * seuraava liike), äänimerkit ja ääniohjaus. Näppäimet: välilyönti = tauko/jatka,
 * → = ohita vaihe, Esc = lopeta.
 */
export default function CircuitSession({ circuit, kettlebellKg, onClose }: { circuit: Circuit; kettlebellKg: number | null; onClose: (logged: boolean) => void }) {
  const phases = useMemo(() => buildPhases(circuit), [circuit]);
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ExerciseScene | null>(null);
  const loaded = useRef<string>("");

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState<Status>("kaynnissa");
  const [sound, setSound] = useState(soundEnabled);
  const [saved, setSaved] = useState<"ei" | "tallennettu" | "virhe">("ei");
  const [, setTick] = useState(0);

  // Ajanotto refeissä, jotta silmukka ei aiheuta turhia renderöintejä.
  const phaseStart = useRef(performance.now());
  const pausedAt = useRef<number | null>(null);
  const sessionStart = useRef(performance.now());
  const pausedTotal = useRef(0);
  const indexRef = useRef(0);
  const lastBeep = useRef(-1);
  const done = useRef(new Set<number>());

  const elapsed = () => ((pausedAt.current ?? performance.now()) - phaseStart.current) / 1000;
  const activeSeconds = () => ((pausedAt.current ?? performance.now()) - sessionStart.current - pausedTotal.current) / 1000;

  const goTo = useCallback(
    (i: number) => {
      const cur = phases[indexRef.current];
      if (cur && countsAsDone(cur, elapsed())) done.current.add(indexRef.current);
      if (i >= phases.length) {
        setStatus("valmis");
        return;
      }
      indexRef.current = Math.max(0, i);
      lastBeep.current = -1;
      phaseStart.current = pausedAt.current ?? performance.now();
      setIndex(indexRef.current);
    },
    [phases],
  );

  // Ääniohjaus (#88): työjakson liike, levossa seuraava liike ja lopetus.
  useEffect(() => {
    if (status === "valmis") {
      say(CIRCUIT_DONE, true);
      return;
    }
    if (status !== "kaynnissa") return;
    const p = phases[index];
    if (!p) return;
    const station = circuit.stations[p.station];
    if (!station) return;
    if (p.kind === "tyo") say(circuitWorkCue(nameOf(station.slug), p.seconds), true);
    else if (p.kind === "kierroslepo") say(circuitRestCue(nameOf(station.slug), p.round + 1), true);
    else say(circuitRestCue(nameOf(station.slug), null), true);
  }, [index, status, phases, circuit]);
  useEffect(() => hush, []);

  // Taukomuistutus ei keskeytä käynnissä olevaa piiriä.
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
      sceneRef.current = new ExerciseScene(hostRef.current);
      // Uusi näkymä on tyhjä: liike ladataan siihen uudelleen (React kehitystilassa luo näkymän kahdesti).
      loaded.current = "";
    } catch (e) {
      console.error(e);
    }
    return () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Hahmo näyttää työssä tehtävän liikkeen ja levossa seuraavan; levossa hitaammin.
  useEffect(() => {
    const scene = sceneRef.current;
    const p = phases[index];
    const station = p && circuit.stations[p.station];
    if (!scene || !station) return;
    const slug = station.slug;
    const anim = ANIMATIONS[exerciseBySlug(slug)?.animation ?? ""];
    if (anim && loaded.current !== slug) {
      scene.setAnimation(anim);
      loaded.current = slug;
    }
    scene.speed = p.kind === "tyo" ? 1 : 0.6;
    scene.playing = !paused && status === "kaynnissa";
  }, [index, phases, circuit, paused, status]);

  // Ajastinsilmukka
  useEffect(() => {
    if (status !== "kaynnissa") return;
    let frame = 0;
    let lastTick = -1;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const i = indexRef.current;
      const p = phases[i];
      if (!p) return;
      const t = elapsed();
      const left = Math.ceil(p.seconds - t);
      // Kolme viimeistä sekuntia piippaa, jotta näyttöä ei tarvitse katsoa.
      if (left <= 3 && left >= 1 && left !== lastBeep.current && pausedAt.current === null) {
        lastBeep.current = left;
        countBeep();
      }
      if (t >= p.seconds) {
        const next = phases[i + 1];
        if (next?.kind === "tyo") workBeep();
        else if (!next) doneBeep();
        goTo(i + 1);
        return;
      }
      const tick = Math.floor(t * 4);
      if (tick !== lastTick) {
        lastTick = tick;
        setTick(tick);
      }
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [status, phases, goTo]);

  const togglePause = useCallback(() => {
    if (pausedAt.current === null) {
      pausedAt.current = performance.now();
      setPaused(true);
    } else {
      const d = performance.now() - pausedAt.current;
      phaseStart.current += d;
      pausedTotal.current += d;
      pausedAt.current = null;
      setPaused(false);
    }
  }, []);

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
      else if (e.key === "Escape") stop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, togglePause, goTo, stop, onClose, saved]);

  const save = useCallback(async () => {
    const sum = summarizeCircuit(circuit, phases, done.current, activeSeconds());
    if (sum.intervals === 0) return;
    try {
      await saveCircuitSession({
        level: circuit.level,
        workSec: circuit.work,
        restSec: circuit.rest,
        rounds: circuit.rounds,
        roundsDone: sum.rounds,
        intervalsDone: sum.intervals,
        durationSec: sum.durationSec,
        exercises: circuit.stations.map((s) => s.slug),
      });
      setSaved("tallennettu");
    } catch (e) {
      console.error(e);
      setSaved("virhe");
    }
  }, [circuit, phases]);

  // Valmis piiri kirjautuu itse.
  useEffect(() => {
    if (status === "valmis" && saved === "ei") {
      pausedAt.current ??= performance.now();
      save();
    }
  }, [status, saved, save]);

  if (status !== "kaynnissa") {
    const sum = summarizeCircuit(circuit, phases, done.current, activeSeconds());
    return (
      <div className="stretch-session done" role="dialog" aria-label="Kuntopiiri päättyi">
        {/* Avaimet estävät Reactia käyttämästä 3D-näyttämön elementtiä uudelleen yhteenvedolle. */}
        <div className="stretch-summary" key="yhteenveto">
          <p className="eyebrow">Kuntopiiri</p>
          <h2>{status === "valmis" ? "Hienoa, piiri tehty!" : "Kuntopiiri päättyi"}</h2>
          <p>
            {sum.rounds}/{circuit.rounds} kierrosta · {sum.intervals} työjaksoa · {fmtClock(sum.durationSec)} min
          </p>
          {saved === "tallennettu" && <p className="done-note">✓ Kirjattu treenihistoriaan. Piiri ei vaikuta voimaliikkeiden painoihin.</p>}
          {saved === "virhe" && <p className="error">Kirjaus epäonnistui.</p>}
          <div className="row">
            {status === "lopetettu" && saved === "ei" && sum.intervals > 0 && (
              <button className="btn primary" onClick={() => save()}>
                Kirjaa tehty osuus
              </button>
            )}
            <button className={saved === "tallennettu" || sum.intervals === 0 ? "btn primary" : "btn"} onClick={() => onClose(saved === "tallennettu")} autoFocus>
              Sulje
            </button>
          </div>
        </div>
      </div>
    );
  }

  const p = phases[index];
  const t = elapsed();
  const left = p ? Math.max(0, Math.ceil(p.seconds - t)) : 0;
  const station = p ? circuit.stations[p.station] : undefined;
  const ex = station ? exerciseBySlug(station.slug) : undefined;
  const totalLeft = p ? remainingSeconds(phases, index, t) : 0;
  const upcoming = phases.slice(index + 1).find((q) => q.kind === "tyo");
  const showNext = p?.kind === "tyo" && upcoming ? circuit.stations[upcoming.station] : undefined;
  const usesKettlebell = !!ex && ex.equipment.includes("Kahvakuula");

  return (
    <div className="stretch-session" role="dialog" aria-label="Ohjattu kuntopiiri">
      <div className="stretch-stage" ref={hostRef} key="nayttamo" />
      <aside className="stretch-panel">
        <p className="eyebrow">
          Kuntopiiri · kierros {Math.min((p?.round ?? 0) + 1, circuit.rounds)}/{circuit.rounds} · {fmtClock(Math.ceil(totalLeft))} jäljellä
        </p>
        <div className="stretch-progress" aria-hidden>
          <div style={{ width: `${(index / phases.length) * 100}%` }} />
        </div>
        {p && ex && (
          <>
            <span className={`phase-badge ${p.kind}`}>{PHASE_LABEL[p.kind]}</span>
            <h2>
              {p.kind === "tyo" ? "" : "Seuraavaksi: "}
              {ex.name}
            </h2>
            <div className={`stretch-clock circuit-clock ${p.kind}`} role="timer" aria-live="off">
              <span className="big">{left}</span>
              <span className="label">s</span>
            </div>
            <p className="stretch-cue">{ex.tips[0] ?? ex.steps[0]}</p>
            {usesKettlebell && kettlebellKg && <p className="muted small">Kahvakuula {kettlebellKg} kg</p>}
          </>
        )}
        {showNext && (
          <p className="stretch-next">
            Seuraavaksi: <strong>{nameOf(showNext.slug)}</strong>
          </p>
        )}
        <div className="stretch-controls">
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
        <p className="hint">Välilyönti = tauko · → ohita vaihe</p>
      </aside>
    </div>
  );
}
