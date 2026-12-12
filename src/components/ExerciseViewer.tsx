import { useEffect, useRef, useState } from "react";
import { CAMERA_VIEWS } from "../anim/cameraViews";
import { ExerciseScene } from "../anim/scene";
import type { ExerciseAnimation } from "../anim/types";

const SPEEDS = [0.5, 1, 1.5];

/**
 * 3D-katselin: toistaa liikkeen animaatiota, jota voi kääntää hiirellä. `mirror` näyttää
 * toispuolisen venytyksen oikean puolen, `holdSeconds` venytyksen pidon pituuden silmukassa.
 */
export default function ExerciseViewer({
  animation,
  mirror = false,
  holdSeconds,
}: {
  animation: ExerciseAnimation | undefined;
  mirror?: boolean;
  holdSeconds?: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ExerciseScene | null>(null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    try {
      sceneRef.current = new ExerciseScene(hostRef.current);
    } catch (e) {
      setError("3D-näkymää ei voitu käynnistää (WebGL ei käytettävissä).");
      console.error(e);
    }
    return () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (sceneRef.current && holdSeconds !== undefined) sceneRef.current.holdSeconds = holdSeconds;
    if (animation) sceneRef.current?.setAnimation(animation, { mirror });
  }, [animation, mirror, holdSeconds]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.playing = playing;
  }, [playing]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.speed = speed;
  }, [speed]);

  return (
    <div className="viewer">
      <div className="viewer-canvas" ref={hostRef}>
        {error && <p className="viewer-error">{error}</p>}
        {!animation && !error && <p className="viewer-error">Tälle liikkeelle ei ole vielä animaatiota.</p>}
      </div>
      <div className="viewer-controls">
        <button onClick={() => setPlaying((p) => !p)}>{playing ? "⏸ Tauko" : "▶ Toista"}</button>
        <div className="segmented" role="group" aria-label="Nopeus">
          {SPEEDS.map((s) => (
            <button key={s} className={s === speed ? "active" : ""} onClick={() => setSpeed(s)}>
              {s}×
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Kuvakulma">
          {CAMERA_VIEWS.map(({ view, label }) => (
            <button key={view} onClick={() => sceneRef.current?.setView(view)}>
              {label}
            </button>
          ))}
        </div>
        <button onClick={() => sceneRef.current?.resetCamera()}>Palauta kamera</button>
        <span className="hint">Vedä kääntääksesi, rulla zoomaa</span>
      </div>
    </div>
  );
}
