import { useMemo, useState } from "react";
import { RHYTHMS, SLOT_LABELS, TEMPLATES, calcTargets, isComplete, mealsPerDayOf, type CompleteProfile, type DietProfile } from "../../diet/calc";
import { saveDietProfile } from "../../diet/repo";
import { fmtNum } from "../../training/format";
import { NumInput } from "../training/shared";
import { ProfileFields, TargetsBreakdown, fmtKcal } from "./shared";

/** Tavoitteet: profiili, ruokavaliopohja ja makrojen säätö. Muutokset näkyvät heti esikatselussa. */
export default function TargetsView({
  profile,
  activityHint,
  onSaved,
}: {
  profile: CompleteProfile;
  activityHint: string | null;
  onSaved: () => void;
}) {
  const [p, setP] = useState<DietProfile>(profile);
  const [saved, setSaved] = useState(false);
  const targets = useMemo(() => (isComplete(p) ? calcTargets(p) : null), [p]);
  const dirty = JSON.stringify(p) !== JSON.stringify(profile);
  const template = TEMPLATES[p.goal ?? profile.goal];
  const rhythm = RHYTHMS[mealsPerDayOf(p)];

  async function save() {
    await saveDietProfile(p);
    setSaved(true);
    onSaved();
  }

  return (
    <div className="wizard">
      <div className="wizard-form">
        <ProfileFields
          p={p}
          onChange={(n) => {
            setP(n);
            setSaved(false);
          }}
          activityHint={activityHint}
        />
        <fieldset>
          <legend>Makrot</legend>
          <div className="row">
            <label>
              Proteiini{" "}
              <NumInput label="Proteiini grammaa per kilo" value={p.proteinPerKg ?? template.proteinPerKg} onCommit={(v) => setP({ ...p, proteinPerKg: v })} /> g/kg
            </label>
            <label>
              Rasva <NumInput label="Rasvan osuus energiasta" value={p.fatPct ?? template.fatPct} onCommit={(v) => setP({ ...p, fatPct: v })} /> %
            </label>
            {(p.proteinPerKg !== null || p.fatPct !== null || p.mealsPerDay !== null) && (
              <button className="btn" onClick={() => setP({ ...p, proteinPerKg: null, fatPct: null, mealsPerDay: null })}>
                Palauta pohjan oletukset
              </button>
            )}
          </div>
          <p className="hint-text">Hiilihydraatit täyttävät loput energiasta. Pohjan oletus: proteiini {fmtNum(template.proteinPerKg)} g/kg, rasva {template.fatPct} %.</p>
        </fieldset>
        <div className="row">
          <button className="btn primary" onClick={save} disabled={!dirty || !targets}>
            Tallenna
          </button>
          {saved && !dirty && <span className="done-note">Tallennettu. Ateriasuunnitelma päivittyi.</span>}
        </div>
      </div>

      <aside className="wizard-preview">
        <h3>Ruokavaliopohja: {template.label}</h3>
        <p className="muted small">{template.text}</p>
        {targets ? <TargetsBreakdown t={targets} /> : <p className="muted">Täytä perustiedot.</p>}
        <h4>Ateriarytmi</h4>
        <ul className="sample-day">
          {rhythm.map((r) => (
            <li key={r.slot}>
              <span>{SLOT_LABELS[r.slot]}</span>
              <span className="sub">
                {Math.round(r.share * 100)} %{targets ? ` · ${fmtKcal(r.share * targets.kcal)}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
