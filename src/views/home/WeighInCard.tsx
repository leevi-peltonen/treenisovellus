import { useCallback, useState } from "react";
import { getDietProfile, listWeights, saveWeight } from "../../diet/repo";
import { isComplete } from "../../diet/calc";
import { daysBetween, todayIso } from "../../training/dates";
import { fmtNum } from "../../training/format";
import { NumInput, useAsync } from "../training/shared";

/** Punnitusväli päivinä: kortti ilmestyy, kun edellisestä punnituksesta on näin kauan. */
export const WEIGH_IN_DAYS = 3;

/**
 * Punnituskortti Tänään-sivulla: näkyy vain, kun punnitus on ajankohtainen, jotta painotrendi
 * ja kaloritavoitteen tarkistus (#52) saavat tasaisesti dataa ilman erillistä muistamista.
 */
export default function WeighInCard() {
  const today = todayIso();
  const [saved, setSaved] = useState<number | null>(null);
  const [kg, setKg] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const info = useAsync(
    useCallback(async () => {
      const [profile, weights] = await Promise.all([getDietProfile(), listWeights()]);
      if (!isComplete(profile)) return null;
      const last = weights[weights.length - 1] ?? null;
      const due = !last || daysBetween(last.date, today) >= WEIGH_IN_DAYS;
      return due ? { last } : null;
    }, [today]),
  );

  if (saved !== null)
    return (
      <section className="panel home-card">
        <p className="done-note">✓ Punnittu: {fmtNum(saved, 1)} kg. Trendi ja kaloritavoite päivittyvät itsestään.</p>
      </section>
    );
  if (!info.data) return null;
  const { last } = info.data;

  async function save() {
    if (!kg) return;
    try {
      await saveWeight(today, kg);
      setSaved(kg);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }

  return (
    <section className="panel home-card">
      <h3>Punnitus</h3>
      <p className="muted small">
        {last ? `Edellinen ${fmtNum(last.kg, 1)} kg, ${daysBetween(last.date, today)} päivää sitten.` : "Ei vielä punnituksia."} Punnitse aamulla ennen
        aamupalaa.
      </p>
      <div className="row">
        <NumInput label="Paino tänään" value={kg} onCommit={setKg} /> kg
        <button className="btn primary" onClick={save} disabled={!kg}>
          Tallenna
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
