import { useMemo, useState } from "react";
import { SLOT_LABELS, TEMPLATES, activityLabel, calcTargets, isComplete, mealsPerDayOf, type DietProfile } from "../../diet/calc";
import { planDay } from "../../diet/planner";
import type { FoodFilter } from "../../diet/filter";
import { saveDietProfile, saveWeight } from "../../diet/repo";
import { todayIso } from "../../training/dates";
import { MacroLine, ProfileFields, TargetsBreakdown, fmtKcal } from "./shared";

/** Ruokavalion ohjattu aloitus: oletukset täytetään valmiiksi treeniohjelman ja profiilin tiedoista. */
export default function DietWizard({
  initial,
  activityHint,
  filter,
  onDone,
}: {
  initial: DietProfile;
  activityHint: string | null;
  filter: FoodFilter;
  onDone: () => void;
}) {
  const [p, setP] = useState<DietProfile>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targets = useMemo(() => (isComplete(p) ? calcTargets(p) : null), [p]);
  const sample = useMemo(() => (targets ? planDay(todayIso(), targets, mealsPerDayOf(p), p.style, {}, filter) : null), [targets, p, filter]);
  const missing = [
    !p.sex && "sukupuoli",
    !p.birthYear && "syntymävuosi",
    !p.heightCm && "pituus",
    !p.weightKg && "paino",
  ].filter(Boolean);

  async function start() {
    if (!isComplete(p)) return;
    setBusy(true);
    try {
      await saveDietProfile(p);
      // Ensimmäinen punnitus aloittaa painonseurannan ilman erillistä kirjausta.
      await saveWeight(todayIso(), p.weightKg);
      onDone();
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
      setBusy(false);
    }
  }

  return (
    <div className="wizard">
      <div className="wizard-form">
        <h2>Lasketaan sinulle ruokavalio</h2>
        <p className="muted">
          Sovellus laskee kalori- ja makrotavoitteet ja tekee niistä valmiin ateriasuunnitelman joka päivälle. Esitäytin, mitä
          treeniohjelmasta jo tiedetään.
        </p>
        <ProfileFields p={p} onChange={setP} activityHint={activityHint} />
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="btn primary big" onClick={start} disabled={!targets || busy}>
            {busy ? "Tallennetaan…" : "Aloita ruokavalio"}
          </button>
          {missing.length > 0 && <span className="muted small">Puuttuu: {missing.join(", ")}</span>}
        </div>
      </div>

      <aside className="wizard-preview">
        <h3>Esikatselu</h3>
        {targets && sample && p.goal && p.activity ? (
          <>
            <p className="muted">
              {TEMPLATES[p.goal].label} · {activityLabel(p.activity).toLowerCase()} aktiivisuus · {mealsPerDayOf(p)} ateriaa
            </p>
            <TargetsBreakdown t={targets} />
            <h4>Esimerkkipäivä</h4>
            <ul className="sample-day">
              {sample.meals.map((m) => (
                <li key={m.slot}>
                  <span className="eyebrow">
                    {SLOT_LABELS[m.slot]} · {fmtKcal(m.totals.kcal)}
                  </span>
                  <span>{m.meal.name}</span>
                </li>
              ))}
            </ul>
            <MacroLine m={sample.totals} />
          </>
        ) : (
          <p className="muted">Täytä perustiedot, niin näet tavoitteet ja esimerkkipäivän.</p>
        )}
      </aside>
    </div>
  );
}
