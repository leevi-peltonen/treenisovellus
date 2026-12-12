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
import { WEEKDAY_SHORT } from "../../training/dates";
import { createProgram, getInventory, getProfile, saveInventory, saveProfile, type ProgramSummary } from "../../training/repo";
import { HOME_INVENTORY, type Inventory } from "../../training/inventory";
import InventoryEditor from "../../components/InventoryEditor";
import { listAvoided } from "../../training/prefs";
import { fmtKg, fmtRange } from "../../training/format";
import { exerciseName } from "./shared";
import { SEXES, SEX_LABELS, type Sex } from "../../diet/calc";
import { oneOf } from "../../parse";
import { postureBlock, postureEnabled, setPostureMode } from "../../training/posture";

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
  const [inventory, setInventory] = useState<Inventory>(HOME_INVENTORY);
  const [avoid, setAvoid] = useState<string[]>([]);
  const [bodyweight, setBodyweight] = useState("");
  const [sex, setSex] = useState<Sex | null>(null);
  const [posture, setPosture] = useState(false);
  // Vain käyttäjän muuttama valinta tallennetaan; muuten automaattitila (liikkuvuustesti) jää voimaan.
  const [postureTouched, setPostureTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getInventory()
      .then(setInventory)
      .catch(() => {});
    listAvoided()
      .then((list) => setAvoid(list.map((a) => a.slug)))
      .catch(() => {});
    postureEnabled()
      .then(setPosture)
      .catch(() => {});
    getProfile()
      .then((p) => {
        if (p.weightKg) setBodyweight(String(p.weightKg));
        if (p.sex) setSex(p.sex);
      })
      .catch(() => {});
  }, []);

  const bw = Number(bodyweight.replace(",", ".")) || null;
  const settings = useMemo(
    () => ({ level, goal, weekdays, equipment: inventory.items, inventory, avoid, bodyweightKg: bw, sex }),
    [level, goal, weekdays, inventory, avoid, bw, sex],
  );
  const preview = useMemo(() => generateProgram(settings), [settings]);

  const setCount = (n: number) => setWeekdays(DEFAULT_WEEKDAYS[n]);
  const toggleDay = (d: number) =>
    setWeekdays((w) => (w.includes(d) ? (w.length > 1 ? w.filter((x) => x !== d) : w) : [...w, d].sort()));

  async function create() {
    setBusy(true);
    setError(null);
    try {
      if (bw || sex) await saveProfile({ weightKg: bw, sex });
      await saveInventory(inventory);
      if (postureTouched) await setPostureMode(posture ? "on" : "off");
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
          <legend>Välineet ja painot</legend>
          <InventoryEditor value={inventory} onChange={setInventory} />
          <p className="hint-text">Sovellus ehdottaa vain painoja, jotka näillä välineillä saa tehtyä. Voit muuttaa niitä myöhemmin Asetuksista.</p>
        </fieldset>

        <fieldset>
          <legend>Painotus</legend>
          <label className="check-row">
            <input
              type="checkbox"
              checked={posture}
              onChange={(e) => {
                setPosture(e.target.checked);
                setPostureTouched(true);
              }}
            />{" "}
            Ryhti ja lantion asento
          </label>
          <p className="hint-text">
            Jokaisen treenin loppuun tulee kaksi keskivartaloa ja pakaroita vahvistavaa liikettä, jotka tukevat istumatyötä tekevää ja lantion
            etukallistusta. Oletuksena päällä, jos liikkuvuustesti viittaa kireisiin lonkankoukistajiin.
          </p>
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
        {preview.days.map((d, di) => (
          <div key={d.name} className="preview-day">
            <h4>{d.name}</h4>
            <ul>
              {[...d.exercises, ...(posture ? postureBlock(di, inventory.items, d.exercises.map((e) => e.slug), level, avoid) : [])].map((e) => (
                <li key={e.slug}>
                  <span>
                    {exerciseName(e.slug)}
                    {posture && !d.exercises.includes(e as (typeof d.exercises)[number]) && <span className="muted"> · ryhti</span>}
                  </span>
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
