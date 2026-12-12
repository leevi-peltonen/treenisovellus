import { useCallback, useEffect, useMemo, useState } from "react";
import { RHYTHMS, SLOT_LABELS, TEMPLATES, calcTargets, isComplete, mealsPerDayOf } from "../../diet/calc";
import { CYCLE_KEY } from "../../diet/adapt";
import { FILTER_KEY, NO_FILTER, parseFilter, type FoodFilter } from "../../diet/filter";
import { getActiveProgram, getSetting, setSetting } from "../../training/repo";
import { fmtNum } from "../../training/format";
import { NumInput } from "../training/shared";
import { ProfileFields, TargetsBreakdown, fmtKcal } from "../diet/shared";
import FilterFields from "../diet/FilterFields";
import HouseholdFields from "../diet/HouseholdFields";
import { DEFAULT_HOUSEHOLD, HOUSEHOLD_KEY, parseHousehold, type Household } from "../../diet/household";
import { useDietProfile } from "./useDietProfile";

/** Ruokavalion asetukset: ateriarytmi, makrot, treeni- ja lepopäivät sekä hinta ja allergiat. */
export default function DietSettings() {
  const { profile: p, change, status } = useDietProfile();
  const [cycling, setCycling] = useState(true);
  const [hasProgram, setHasProgram] = useState(false);
  const [filter, setFilter] = useState<FoodFilter>(NO_FILTER);
  const [household, setHousehold] = useState<Household>(DEFAULT_HOUSEHOLD);

  const reload = useCallback(() => {
    Promise.all([getSetting(CYCLE_KEY), getSetting(FILTER_KEY), getActiveProgram(), getSetting(HOUSEHOLD_KEY)])
      .then(([cycle, raw, program, rawHousehold]) => {
        setCycling(cycle !== "0");
        setFilter(parseFilter(raw));
        setHousehold(parseHousehold(rawHousehold));
        setHasProgram(!!program);
      })
      .catch(() => undefined);
  }, []);
  useEffect(reload, [reload]);

  const targets = useMemo(() => (p && isComplete(p) ? calcTargets(p) : null), [p]);
  if (!p) return <section className="settings-section">{status ? <p className="error">{status}</p> : <p className="muted">Ladataan…</p>}</section>;

  const template = p.goal ? TEMPLATES[p.goal] : null;
  const rhythm = RHYTHMS[mealsPerDayOf(p)];

  return (
    <section className="settings-section">
      <h3>Ruokavalio</h3>
      <div className="wizard">
        <div className="wizard-form">
          <ProfileFields p={p} onChange={change} parts={["ruokavalio"]} />
          <fieldset>
            <legend>Treeni- ja lepopäivät</legend>
            <label className="check-row">
              <input type="checkbox" checked={cycling} onChange={(e) => setSetting(CYCLE_KEY, e.target.checked ? "1" : "0").then(reload)} />
              Treenipäivinä enemmän ja lepopäivinä vähemmän hiilihydraatteja
            </label>
            <p className="hint-text">
              {hasProgram
                ? "Treenipäivät tulevat treenikalenterista. Treenipäivänä noin 10 % enemmän energiaa, lepopäivinä vastaavasti vähemmän, joten viikon kokonaismäärä pysyy samana."
                : "Tarvitsee aktiivisen treeniohjelman, josta treenipäivät luetaan."}
            </p>
          </fieldset>
          <FilterFields filter={filter} style={p.style} onSaved={reload} />
          <HouseholdFields household={household} ownKcal={targets?.kcal ?? null} onSaved={reload} />
          {template && (
            <details className="settings-more">
              <summary>Lisäasetukset: makrot</summary>
              <div className="row">
                <label>
                  Proteiini{" "}
                  <NumInput label="Proteiini grammaa per kilo" value={p.proteinPerKg ?? template.proteinPerKg} onCommit={(v) => change({ ...p, proteinPerKg: v })} /> g/kg
                </label>
                <label>
                  Rasva <NumInput label="Rasvan osuus energiasta" value={p.fatPct ?? template.fatPct} onCommit={(v) => change({ ...p, fatPct: v })} /> %
                </label>
                {(p.proteinPerKg !== null || p.fatPct !== null) && (
                  <button className="btn" onClick={() => change({ ...p, proteinPerKg: null, fatPct: null })}>
                    Palauta oletukset
                  </button>
                )}
              </div>
              <p className="hint-text">
                Hiilihydraatit täyttävät loput energiasta. Oletus: proteiini {fmtNum(template.proteinPerKg)} g/kg, rasva {template.fatPct} %.
              </p>
            </details>
          )}
          {status && <p className="hint-text">{status}</p>}
        </div>
        <aside className="wizard-preview">
          {template && <h3>Ruokavaliopohja: {template.label}</h3>}
          {targets ? <TargetsBreakdown t={targets} /> : <p className="muted">Täytä perustiedot kohdassa Minä ja tavoite.</p>}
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
    </section>
  );
}
