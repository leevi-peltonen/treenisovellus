import { useEffect, useMemo, useState } from "react";
import { stretchBySlug, formatDose, STRETCH_AREAS, type StretchArea } from "../../data/stretches";
import {
  alternatives,
  generateRoutine,
  ROUTINE_INFO,
  ROUTINE_TYPES,
  seedFrom,
  STRETCH_GEAR,
  swapItem,
  type Routine,
  type RoutineType,
  type StretchGear,
} from "../../stretching/generator";
import { deleteStretchSession, getStretchGear, getStretchGoal, saveStretchGear, saveStretchGoal, type StretchGoal } from "../../stretching/repo";
import { goalProgress, streak, weeklyMinutes } from "../../stretching/stats";
import { latestWeights } from "../../stretching/mobility";
import { formatLong, formatShort, todayIso } from "../../training/dates";
import { fmtClock } from "../../training/format";
import type { Program, WorkoutSummary } from "../../training/repo";
import StretchSession, { routineLabel } from "./StretchSession";
import MobilityPanel from "./MobilityPanel";
import ReminderPanel from "./ReminderPanel";
import { trainingMuscleGroups, useStretchSessions } from "./hooks";
import { ConfirmButton } from "../training/shared";
import "./stretching.css";

const minutesText = (sec: number) => `${Math.max(1, Math.round(sec / 60))} min`;

/** Treeni-välilehden Venyttely: rutiinin valinta ja esikatselu, tilanne, testit, muistutus ja historia. */
export default function StretchingView({ program, workouts }: { program: Program | null; workouts: WorkoutSummary[] }) {
  const today = todayIso();
  const { sessions, error } = useStretchSessions();
  const [type, setType] = useState<RoutineType>("lantion-asento");
  const [minutes, setMinutes] = useState(10);
  const [gear, setGear] = useState<StretchGear[]>([...STRETCH_GEAR]);
  const [emphasis, setEmphasis] = useState<StretchArea[]>([]);
  const [weights, setWeights] = useState<Partial<Record<StretchArea, number>>>({});
  const [variant, setVariant] = useState(0);
  const [routine, setRoutine] = useState<Routine | null>(null);
  const [running, setRunning] = useState<Routine | null>(null);
  const [goal, setGoal] = useState<StretchGoal | null>(null);

  useEffect(() => {
    getStretchGear().then(setGear).catch(() => undefined);
    getStretchGoal().then(setGoal).catch(() => undefined);
    latestWeights().then(setWeights);
  }, []);

  const muscleGroups = useMemo(() => trainingMuscleGroups(program, workouts, today), [program, workouts, today]);

  // Rutiini kootaan uudelleen aina kun valinnat muuttuvat; "Arvo uusi" vaihtaa siementä.
  useEffect(() => {
    setRoutine(
      generateRoutine({ type, minutes, equipment: gear, emphasis, muscleGroups, weights, seed: seedFrom(`${today}:${type}:${minutes}:${variant}`) }),
    );
  }, [type, minutes, gear, emphasis, muscleGroups, weights, today, variant]);

  const chooseType = (t: RoutineType) => {
    setType(t);
    const options = ROUTINE_INFO[t].minutes;
    if (!options.includes(minutes)) setMinutes(options[0]);
  };

  const toggleGear = (g: StretchGear) => {
    const next = gear.includes(g) ? gear.filter((x) => x !== g) : [...gear, g];
    setGear(next);
    saveStretchGear(next).catch(() => undefined);
  };

  const updateGoal = (g: StretchGoal) => {
    setGoal(g);
    saveStretchGoal(g).catch(() => undefined);
  };

  const weekly = weeklyMinutes(sessions, 6, today);
  const progress = goal ? goalProgress(sessions, goal, today) : null;
  const maxWeek = Math.max(10, ...weekly.map((w) => w.minutes));

  return (
    <div className="stretching">
      <section className="panel">
        <h3>Aloita venyttely</h3>
        <div className="routine-types">
          {ROUTINE_TYPES.map((t) => (
            <button key={t} className={t === type ? "card-option active" : "card-option"} onClick={() => chooseType(t)}>
              <strong>{ROUTINE_INFO[t].label}</strong>
              <span>{ROUTINE_INFO[t].text}</span>
            </button>
          ))}
        </div>
        <div className="row" style={{ marginTop: "0.7rem", flexWrap: "wrap" }}>
          <div className="segmented" role="group" aria-label="Kesto">
            {ROUTINE_INFO[type].minutes.map((m) => (
              <button key={m} className={m === minutes ? "active" : ""} onClick={() => setMinutes(m)}>
                {m} min
              </button>
            ))}
          </div>
          <div className="checks" style={{ marginTop: 0 }}>
            {STRETCH_GEAR.map((g) => (
              <label key={g}>
                <input type="checkbox" checked={gear.includes(g)} onChange={() => toggleGear(g)} /> {g}
              </label>
            ))}
          </div>
        </div>
        <details style={{ marginTop: "0.5rem" }}>
          <summary className="muted">Painota alueita ({emphasis.length ? emphasis.join(", ") : "ei valintaa"})</summary>
          <div className="chips" style={{ marginTop: "0.4rem" }}>
            {STRETCH_AREAS.map((a) => (
              <button
                key={a}
                className={emphasis.includes(a) ? "chip active" : "chip"}
                onClick={() => setEmphasis((e) => (e.includes(a) ? e.filter((x) => x !== a) : [...e, a]))}
              >
                {a}
              </button>
            ))}
          </div>
        </details>
        {(type === "treenin-jalkeen" || type === "lammittely") && muscleGroups.length > 0 && (
          <p className="muted small">Painottaa päivän treeniä: {muscleGroups.join(", ")}.</p>
        )}

        {routine && (
          <>
            <ol className="routine-list">
              {routine.items.map((it, i) => {
                const s = stretchBySlug(it.slug)!;
                const alts = alternatives(routine, i, { equipment: gear });
                return (
                  <li key={`${it.slug}-${i}`}>
                    <span className="n">{i + 1}.</span>
                    <span>
                      <strong>{s.name}</strong> <span className="muted small">· {s.area}</span>
                    </span>
                    <span className="dose-pill">{formatDose(s, it.dose)}</span>
                    {alts.length > 0 ? (
                      <select aria-label={`Vaihda ${s.name}`} value="" onChange={(e) => e.target.value && setRoutine(swapItem(routine, i, e.target.value))}>
                        <option value="">Vaihda…</option>
                        {alts.map((a) => (
                          <option key={a.slug} value={a.slug}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span />
                    )}
                  </li>
                );
              })}
            </ol>
            <div className="row">
              <button className="btn primary big" onClick={() => setRunning(routine)} disabled={routine.items.length === 0}>
                ▶ Aloita ({minutesText(routine.totalSeconds)})
              </button>
              <button className="btn" onClick={() => setVariant((v) => v + 1)}>
                Arvo uusi
              </button>
              <span className="muted small">{routine.items.length} venytystä, kesto sisältää siirtymät asentoon</span>
            </div>
          </>
        )}
      </section>

      <section className="panel">
        <h3>Tilanne</h3>
        {error && <p className="error">{error}</p>}
        <div className="stat-row">
          <div>
            <div className="big-num">{streak(sessions, today)}</div>
            <span className="muted small">päivän putki</span>
          </div>
          <div>
            <div className="big-num">{weekly[0]?.minutes ?? 0} min</div>
            <span className="muted small">tällä viikolla</span>
          </div>
          {progress && (
            <div>
              <div className="big-num">
                {progress.pelvis}/{progress.pelvisGoal}
              </div>
              <span className="muted small">lantion asento -rutiinia</span>
            </div>
          )}
          {progress && goal?.breaksOnWorkdays && (
            <div>
              <div className="big-num">
                {progress.breakDays}/{progress.breakDaysGoal}
              </div>
              <span className="muted small">työpäivää taukojumpalla</span>
            </div>
          )}
        </div>
        {goal && (
          <div className="row" style={{ marginTop: "0.6rem", flexWrap: "wrap" }}>
            <label>
              Tavoite: lantion asento{" "}
              <select value={goal.pelvisPerWeek} onChange={(e) => updateGoal({ ...goal, pelvisPerWeek: Number(e.target.value) })}>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>{" "}
              kertaa viikossa
            </label>
            <label className="checks" style={{ marginTop: 0 }}>
              <input type="checkbox" checked={goal.breaksOnWorkdays} onChange={(e) => updateGoal({ ...goal, breaksOnWorkdays: e.target.checked })} /> Taukojumppa
              työpäivinä
            </label>
          </div>
        )}
        <div className="week-bars" aria-label="Venyttelyminuutit viikoittain">
          {[...weekly].reverse().map((w) => (
            <div key={w.week} className="week-bar">
              <div className="bar-track">
                <div className="bar-fill" style={{ height: `${(w.minutes / maxWeek) * 100}%` }} />
              </div>
              <span className="small">{w.minutes}</span>
              <span className="muted small">{formatShort(w.week).split(" ")[1]}</span>
            </div>
          ))}
        </div>
      </section>

      <MobilityPanel program={program} onWeights={setWeights} />
      <ReminderPanel />

      <section className="panel">
        <h3>Historia</h3>
        {sessions.length === 0 ? (
          <p className="muted">Ei vielä venyttelykertoja.</p>
        ) : (
          <ul className="stretch-history">
            {sessions.slice(0, 30).map((s) => (
              <li key={s.id}>
                <span>
                  <strong>{routineLabel({ type: s.routineType })}</strong> <span className="muted small">{formatLong(s.date)}</span>
                </span>
                <span className="muted small">
                  {fmtClock(s.durationSec)} min · {s.stretches.map((x) => stretchBySlug(x)?.name ?? x).join(", ")}
                </span>
                <ConfirmButton question="Poistetaanko kirjaus?" onConfirm={() => deleteStretchSession(s.id)}>
                  Poista
                </ConfirmButton>
              </li>
            ))}
          </ul>
        )}
      </section>

      {running && <StretchSession routine={running} onClose={() => setRunning(null)} />}
    </div>
  );
}
