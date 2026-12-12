import { useState } from "react";
import { MUSCLE_GROUPS, type MuscleGroup } from "../../data/exercises";
import type { CustomExercise, CustomLoad, CustomUnit } from "../../data/customExercises";
import { saveCustomExercise } from "../../exerciseStore";
import { EQUIPMENT, EQUIPMENT_LABELS } from "../../training/meta";

const LOADS: { id: CustomLoad; label: string }[] = [
  { id: "kehonpaino", label: "Ilman painoa (kehonpaino tai kuminauha)" },
  { id: "kasipaino", label: "Käsipainot" },
  { id: "kahvakuula", label: "Kahvakuula" },
  { id: "levytanko", label: "Levytanko" },
];

const toLines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

/** Oman liikkeen lisäys ja muokkaus (#11). */
export default function CustomExerciseForm({
  existing,
  onSaved,
  onCancel,
}: {
  existing?: CustomExercise;
  onSaved: (slug: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup>(existing?.muscleGroup ?? "Jalat");
  const [muscles, setMuscles] = useState(existing?.muscles ?? "");
  const [equipment, setEquipment] = useState<string[]>(
    existing ? existing.equipment.split(",").map((x) => x.trim()).filter((x) => x && x !== "Kehonpaino") : [],
  );
  const [steps, setSteps] = useState(existing?.steps.join("\n") ?? "");
  const [tips, setTips] = useState(existing?.tips.join("\n") ?? "");
  const [load, setLoad] = useState<CustomLoad>(existing?.load ?? "kehonpaino");
  const [unit, setUnit] = useState<CustomUnit>(existing?.unit ?? "toistot");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (e: string) => setEquipment((cur) => (cur.includes(e) ? cur.filter((x) => x !== e) : [...cur, e]));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const slug = await saveCustomExercise({ name, muscleGroup, muscles, equipment, steps: toLines(steps), tips: toLines(tips), load, unit }, existing?.id);
      onSaved(slug);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
      setBusy(false);
    }
  }

  return (
    <section className="exercise-detail custom-form">
      <h2>{existing ? "Muokkaa omaa liikettä" : "Uusi oma liike"}</h2>
      <label className="field">
        Nimi
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="esim. Kyykkyhyppy" autoFocus />
      </label>
      <div className="row">
        <label className="field">
          Lihasryhmä
          <select value={muscleGroup} onChange={(e) => setMuscleGroup(e.target.value as MuscleGroup)}>
            {MUSCLE_GROUPS.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <label className="field grow">
          Lihakset
          <input value={muscles} onChange={(e) => setMuscles(e.target.value)} placeholder="esim. Etureidet, pakarat" />
        </label>
      </div>
      <fieldset>
        <legend>Välineet</legend>
        <div className="checks">
          {EQUIPMENT.map((e) => (
            <label key={e}>
              <input type="checkbox" checked={equipment.includes(e)} onChange={() => toggle(e)} /> {EQUIPMENT_LABELS[e]}
            </label>
          ))}
        </div>
        <p className="hint-text">Ilman valintaa liike tehdään kehonpainolla.</p>
      </fieldset>
      <div className="row">
        <label className="field">
          Kuorma
          <select value={load} onChange={(e) => setLoad(e.target.value as CustomLoad)}>
            {LOADS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Kirjataan
          <select value={unit} onChange={(e) => setUnit(e.target.value as CustomUnit)}>
            <option value="toistot">toistoina</option>
            <option value="sekunnit">sekunteina</option>
          </select>
        </label>
      </div>
      <label className="field">
        Suoritus (yksi vaihe per rivi)
        <textarea rows={5} value={steps} onChange={(e) => setSteps(e.target.value)} />
      </label>
      <label className="field">
        Vinkit (yksi per rivi)
        <textarea rows={3} value={tips} onChange={(e) => setTips(e.target.value)} />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="btn primary" onClick={save} disabled={busy || !name.trim()}>
          {busy ? "Tallennetaan…" : "Tallenna"}
        </button>
        <button className="btn" onClick={onCancel}>
          Peruuta
        </button>
      </div>
    </section>
  );
}
