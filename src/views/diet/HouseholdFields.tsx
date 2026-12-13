import { BATCH_LABELS, HOUSEHOLD_KEY, MEMBER_PRESETS, serializeHousehold, type BatchMode, type Household, type HouseholdMember } from "../../diet/household";
import { setSetting } from "../../training/repo";
import { useEffect, useState } from "react";
import { NumInput } from "../training/shared";

/** Talouden muut syöjät ja satsiruoat (#121). Tallentuu heti, kuten muutkin ruokavalion asetukset. */
export default function HouseholdFields({ household, ownKcal, onSaved }: { household: Household; ownKcal: number | null; onSaved: () => void }) {
  function save(next: Household) {
    setSetting(HOUSEHOLD_KEY, serializeHousehold(next)).then(onSaved);
  }
  const setMember = (i: number, m: HouseholdMember) => save({ ...household, members: household.members.map((x, j) => (j === i ? m : x)) });

  return (
    <fieldset>
      <legend>Talous ja satsiruoat</legend>
      <label>
        Satsiruokaa syödään{" "}
        <select value={household.batch} onChange={(e) => save({ ...household, batch: e.target.value as BatchMode })}>
          {(Object.keys(BATCH_LABELS) as BatchMode[]).map((b) => (
            <option key={b} value={b}>
              {BATCH_LABELS[b]}
            </option>
          ))}
        </select>
      </label>
      <p className="hint-text">
        Lämpimät ruoat kokataan kerralla vuoallinen tai kattilallinen kaupan pakkauskoista (esim. makaroonilaatikko: rasia jauhelihaa ja pussi makaronia).
        Sovellus laskee, montako ateriaa satsi riittää, ja täyttää tähteet seuraaville aterioille. Tarvittaessa se tuplaa reseptin, jotta kokkaat noin joka toinen päivä.
      </p>

      <h4>Muut syöjät</h4>
      <ul className="household-list">
        <li className="muted small">Sinä{ownKcal ? `, ${Math.round(ownKcal)} kcal/vrk` : ""}</li>
        {household.members.map((m, i) => (
          <li key={i} className="row">
            <NameInput value={m.name} onCommit={(name) => name !== m.name && setMember(i, { ...m, name })} />
            <NumInput label={`${m.name || "Syöjän"} energiantarve`} value={m.kcal} commitOnBlur onCommit={(v) => v && v >= 500 && setMember(i, { ...m, kcal: v })} />
            <span className="muted small">kcal/vrk</span>
            <button className="link small" onClick={() => save({ ...household, members: household.members.filter((_, j) => j !== i) })}>
              Poista
            </button>
          </li>
        ))}
      </ul>
      <div className="row">
        {MEMBER_PRESETS.map((p) => (
          <button key={p.name} className="btn small" onClick={() => save({ ...household, members: [...household.members, { ...p }] })}>
            + {p.name}
          </button>
        ))}
      </div>
      <p className="hint-text">
        Muiden energiantarve vaikuttaa siihen, kuinka monta ateriaa satsi riittää ja paljonko ostoslistalle tulee. Arvio aikuiselle on noin 2 000–2 500 kcal/vrk.
      </p>
    </fieldset>
  );
}

/** Nimi tallennetaan vasta kentästä poistuttaessa, jottei jokainen näppäily tallennu erikseen. */
function NameInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return <input aria-label="Syöjän nimi" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => onCommit(text.trim())} />;
}
