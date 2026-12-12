import { useCallback, useState } from "react";
import { calcTargets, isComplete } from "../../diet/calc";
import { getDietProfile } from "../../diet/repo";
import type { Level } from "../../training/generator";
import type { WorkoutSummary } from "../../training/repo";
import WeightView from "../diet/WeightView";
import HistoryView from "./HistoryView";
import ProgressView from "./ProgressView";
import { useAsync } from "./shared";

type Part = "historia" | "edistyminen" | "paino";
const PARTS: { id: Part; label: string }[] = [
  { id: "historia", label: "Historia" },
  { id: "edistyminen", label: "Edistyminen" },
  { id: "paino", label: "Paino" },
];

/**
 * Seuranta (#110): kaikki taaksepäin katsova yhdessä paikassa. Historiassa ovat treenit,
 * kuntopiirit ja venyttelyt samalla listalla; edistyminen ja painon kehitys omina osinaan.
 */
export default function TrackingView({
  workouts,
  version,
  level,
  onChanged,
}: {
  workouts: WorkoutSummary[];
  version: number;
  level: Level | null;
  onChanged: () => void;
}) {
  const [part, setPart] = useState<Part>("historia");
  return (
    <div className="tracking">
      <div className="segmented tracking-switch" role="group" aria-label="Seuranta">
        {PARTS.map((p) => (
          <button key={p.id} className={p.id === part ? "active" : ""} onClick={() => setPart(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      {part === "historia" && <HistoryView workouts={workouts} onChanged={onChanged} />}
      {part === "edistyminen" && <ProgressView version={version} level={level} />}
      {part === "paino" && <WeightPart />}
    </div>
  );
}

/** Painon kehitys ja punnitukset; vaatii ruokavalion perustiedot. */
function WeightPart() {
  const [version, setVersion] = useState(0);
  const profile = useAsync(useCallback(() => getDietProfile(), []), version);
  if (profile.error) return <p className="error">{profile.error}</p>;
  if (!profile.data) return <p className="muted">Ladataan…</p>;
  const p = profile.data;
  if (!isComplete(p)) return <p className="muted">Painonseuranta alkaa, kun otat ruokavalion käyttöön Ruokavalio-välilehdellä.</p>;
  return <WeightView profile={p} targets={calcTargets(p)} onProfileChanged={() => setVersion((v) => v + 1)} />;
}
