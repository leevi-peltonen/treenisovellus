import { useEffect, useRef, useState } from "react";
import { DEFAULT_TEMPO, PHASE_LABELS, metronomeAt, parseTempo } from "../../training/tempo";

let ctx: AudioContext | null = null;
/** Lyhyt naksahdus metronomille; jaettu AudioContext, jotta nopeat äänet eivät kuormita. */
function click(freq: number) {
  try {
    ctx ??= new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const t = ctx.currentTime;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.1);
  } catch {
    /* ääni ei ole käytettävissä */
  }
}
const PHASE_FREQ = [440, 660, 880, 660];

/**
 * Tempometronomi treenitilaan (#89): lasku- ja nostovaihe äänimerkeillä ja palkilla sekä
 * toistolaskuri. Näppäin T käynnistää ja pysäyttää (FocusMode välittää `running`-tilan).
 */
export default function Metronome({ tempo, running, onToggle }: { tempo?: string; running: boolean; onToggle: () => void }) {
  const [text, setText] = useState(tempo ?? DEFAULT_TEMPO);
  const parsed = parseTempo(text);
  const [elapsed, setElapsed] = useState(0);
  const lastPhase = useRef<string>("");

  // Ehdotettu tempo vaihtuu liikkeen mukana.
  useEffect(() => setText(tempo ?? DEFAULT_TEMPO), [tempo]);

  const valid = parsed !== null;
  // Tempon teksti käynnistää ajanoton alusta; tempoa ei voi muuttaa käynnissä.
  useEffect(() => {
    if (!running || !valid) return;
    const start = performance.now();
    lastPhase.current = "";
    setElapsed(0);
    const id = window.setInterval(() => setElapsed((performance.now() - start) / 1000), 40);
    return () => window.clearInterval(id);
  }, [running, valid, text]);

  const state = running && parsed ? metronomeAt(parsed, elapsed) : null;
  useEffect(() => {
    if (!state) return;
    const key = `${state.rep}:${state.phase}`;
    if (key !== lastPhase.current) {
      lastPhase.current = key;
      click(PHASE_FREQ[state.phase]);
    }
  }, [state]);

  return (
    <div className="metronome">
      <div className="metronome-bar" aria-hidden>
        <div className="metronome-fill" style={{ height: `${(state?.depth ?? 0) * 100}%` }} />
      </div>
      <div className="metronome-info">
        <div className="row">
          <strong>Tempo</strong>
          <input
            className="num"
            aria-label="Tempo: lasku-pito-nosto-pito sekunteina"
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={running}
            style={{ width: "6.5rem" }}
          />
          <button className={running ? "btn" : "btn primary"} onClick={onToggle} disabled={!parsed}>
            {running ? "Pysäytä (T)" : "Metronomi (T)"}
          </button>
        </div>
        {!parsed && <span className="error small">Kirjoita tempo muodossa 3-1-1-0.</span>}
        {state ? (
          <span className="metronome-state">
            Toisto {state.rep} · {PHASE_LABELS[state.phase]}
          </span>
        ) : (
          <span className="muted small">Lasku – pito – nosto – pito sekunteina.{tempo ? " Progressio ehdottaa tätä tempoa." : ""}</span>
        )}
      </div>
    </div>
  );
}
