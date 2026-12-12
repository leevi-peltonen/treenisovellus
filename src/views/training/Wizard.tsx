import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_WEEKDAYS,
  GOALS,
  GOAL_INFO,
  LEVELS,
  LEVEL_INFO,
  generateProgram,
  type Goal,
  type Level,
} from "../../training/generator";
import { EQUIPMENT, EQUIPMENT_LABELS, EQUIPMENT_PRESETS } from "../../training/meta";
import { WEEKDAY_SHORT } from "../../training/dates";
import { createProgram, getProfile, saveProfile, type ProgramSummary } from "../../training/repo";
import { fmtKg, fmtRange } from "../../training/format";
import { exerciseName } from "./shared";
import { SEXES, SEX_LABELS, type Sex } from "../../diet/calc";
import { oneOf } from "../../parse";

/** Ohjattu ohjelman luonti: muutama valinta, loput hoitaa generaattori. */
export default function Wizard({
  first,
  previous,
  onDone,
  onCancel,
}: {
  first: boolean;
  previous?: ProgramSummary | null;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [level, setLevel] = useState<Level>(previous?.level ?? "aloittelija");
  const [goal, setGoal] = useState<Goal>(previous?.goal ?? "lihasmassa");
  const [weekdays, setWeekdays] = useState<number[]>(previous?.weekdays.length ? previous.weekdays : DEFAULT_WEEKDAYS[3]);
  const [equipment, setEquipment] = useState<string[]>(previous?.equipment ?? [...EQUIPMENT]);
  const [bodyweight, setBodyweight] = useState("");
  const [sex, setSex] = useState<Sex | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getProfile()
      .then((p) => {
        if (p.weightKg) setBodyweight(String(p.weightKg));
        if (p.sex) setSex(p.sex);
      })
      .catch(() => {});
  }, []);

  const bw = Number(bodyweight.replace(",", ".")) || null;
  const settings = { level, goal, weekdays, equipment, bodyweightKg: bw, sex };
  const preview = useMemo(() => generateProgram(settings), [level, goal, weekdays, equipment, bw, sex]); // eslint-disable-line react-hooks/exhaustive-deps

  const setCount = (n: number) => setWeekdays(DEFAULT_WEEKDAYS[n]);
  const toggleDay = (d: number) =>
    setWeekdays((w) => (w.includes(d) ? (w.length > 1 ? w.filter((x) => x !== d) : w) : [...w, d].sort()));
  const toggleEq = (e: string) => setEquipment((cur) => (cur.includes(e) ? cur.filter((x) => x !== e) : [...cur, e]));

  async function create() {
    setBusy(true);
    setError(null);
    try {
      if (bw || sex) await saveProfile({ weightKg: bw, sex });
      await createProgram(settings, preview);
      onDone();
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
      setBusy(false);
    }
  }

  return (
    <div className="wizard">
      <div className="wizard-form">
        <h2>{first ? "Tehdään sinulle treeniohjelma" : "Uusi treeniohjelma"}</h2>
        <p className="muted">
          Vastaa muutamaan kysymykseen, niin sovellus valitsee jaon, liikkeet, sarjat ja painot. Voit säätää kaikkea myöhemmin, mutta
          sinun ei tarvitse.
        </p>

        <fieldset>
          <legend>Treenaustaso</legend>
          <div className="cards">
            {LEVELS.map((l) => (
              <button key={l} className={l === level ? "card-option active" : "card-option"} onClick={() => setLevel(l)}>
                <strong>{LEVEL_INFO[l].label}</strong>
                <span>{LEVEL_INFO[l].text}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Tavoite</legend>
          <div className="cards">
            {GOALS.map((g) => (
              <button key={g} className={g === goal ? "card-option active" : "card-option"} onClick={() => setGoal(g)}>
                <strong>{GOAL_INFO[g].label}</strong>
                <span>{GOAL_INFO[g].text}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Montako kertaa viikossa?</legend>
          <div className="segmented">
            {[2, 3, 4, 5, 6].map((n) => (
              <button key={n} className={weekdays.length === n ? "active" : ""} onClick={() => setCount(n)}>
                {n}
              </button>
            ))}
          </div>
          <div className="weekdays">
            {WEEKDAY_SHORT.map((label, i) => (
              <button key={label} className={weekdays.includes(i + 1) ? "chip active" : "chip"} onClick={() => toggleDay(i + 1)}>
                {label}
              </button>
            ))}
          </div>
          {level === "aloittelija" && weekdays.length > 4 && (
            <p className="hint-text">Aloittelijalle 3–4 kertaa viikossa riittää hyvin ja palautuminen pysyy kunnossa.</p>
          )}
        </fieldset>

        <fieldset>
          <legend>Välineet</legend>
          <div className="chips">
            {EQUIPMENT_PRESETS.map((p) => (
              <button
                key={p.id}
                className={p.items.length === equipment.length && p.items.every((x) => equipment.includes(x)) ? "chip active" : "chip"}
                onClick={() => setEquipment([...p.items])}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="checks">
            {EQUIPMENT.map((e) => (
              <label key={e}>
                <input type="checkbox" checked={equipment.includes(e)} onChange={() => toggleEq(e)} /> {EQUIPMENT_LABELS[e]}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Aloituspainojen arvio (valinnainen)</legend>
          <div className="row">
            <label>
              Kehonpaino{" "}
              <input className="num" inputMode="decimal" value={bodyweight} onChange={(e) => setBodyweight(e.target.value)} placeholder="kg" />
            </label>
            <label>
              Sukupuoli{" "}
              <select value={sex ?? ""} onChange={(e) => setSex(oneOf(SEXES, e.target.value))}>
                <option value="">–</option>
                {SEXES.map((s) => (
                  <option key={s} value={s}>
                    {SEX_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="hint-text">Ilman kehonpainoa valitset painot ensimmäisellä kerralla itse. Sen jälkeen sovellus nostaa niitä automaattisesti.</p>
        </fieldset>

        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="btn primary" onClick={create} disabled={busy}>
            {busy ? "Luodaan…" : "Luo ohjelma"}
          </button>
          {onCancel && (
            <button className="btn" onClick={onCancel}>
              Peruuta
            </button>
          )}
        </div>
      </div>

      <aside className="wizard-preview">
        <h3>Esikatselu</h3>
        <p className="muted">{preview.name}</p>
        {preview.days.map((d) => (
          <div key={d.name} className="preview-day">
            <h4>{d.name}</h4>
            <ul>
              {d.exercises.map((e) => (
                <li key={e.slug}>
                  <span>{exerciseName(e.slug)}</span>
                  <span className="sub">
                    {e.sets} × {fmtRange(e.slug, e.repsMin, e.repsMax)}
                    {e.weightKg ? ` · ${fmtKg(e.weightKg)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </aside>
    </div>
  );
}
