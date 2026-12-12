import { useMemo, useState, type ReactNode } from "react";
import ExerciseViewer from "../components/ExerciseViewer";
import { ANIMATIONS } from "../anim/animations";
import { EXERCISES, MUSCLE_GROUPS } from "../data/exercises";
import { groupByMuscle } from "../data/exerciseGroups";
import { EMPTY_FILTER, equipmentOptions, filterExercises, isFilterActive, type ExerciseFilter } from "../data/exerciseFilter";
import StretchBrowser from "./stretching/StretchBrowser";

const EQUIPMENT_OPTIONS = equipmentOptions(EXERCISES);

// Liikepankissa osa välineistä on pienellä ("penkki"), koska ne ovat listan jatkoja.
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Mode = "liikkeet" | "venytykset";

/** Liikkeet-välilehti: liikepankki ja venytykset samassa näkymässä (ei omaa välilehteä). */
export default function ExercisesView() {
  const [mode, setMode] = useState<Mode>("liikkeet");
  const switcher = (
    <div className="segmented mode-switch" role="group" aria-label="Näytä">
      <button className={mode === "liikkeet" ? "active" : ""} onClick={() => setMode("liikkeet")}>
        Liikkeet
      </button>
      <button className={mode === "venytykset" ? "active" : ""} onClick={() => setMode("venytykset")}>
        Venytykset
      </button>
    </div>
  );
  return mode === "liikkeet" ? <ExerciseBrowser switcher={switcher} /> : <StretchBrowser switcher={switcher} />;
}

function ExerciseBrowser({ switcher }: { switcher: ReactNode }) {
  const [filter, setFilter] = useState<ExerciseFilter>(EMPTY_FILTER);
  const [selected, setSelected] = useState(EXERCISES[0].slug);

  const filtered = useMemo(() => filterExercises(EXERCISES, filter), [filter]);
  const groups = useMemo(() => groupByMuscle(filtered), [filtered]);
  const update = (change: Partial<ExerciseFilter>) => setFilter((f) => ({ ...f, ...change }));

  const exercise = EXERCISES.find((e) => e.slug === selected) ?? EXERCISES[0];

  return (
    <div className="exercises">
      <aside className="exercise-list">
        {switcher}
        <input
          type="search"
          placeholder="Hae liikettä, lihasta tai välinettä…"
          value={filter.query}
          onChange={(e) => update({ query: e.target.value })}
        />
        <div className="chips">
          <button className={filter.muscleGroup === null ? "chip active" : "chip"} onClick={() => update({ muscleGroup: null })}>
            Kaikki
          </button>
          {MUSCLE_GROUPS.map((g) => (
            <button key={g} className={filter.muscleGroup === g ? "chip active" : "chip"} onClick={() => update({ muscleGroup: g })}>
              {g}
            </button>
          ))}
        </div>
        <div className="chips">
          <button className={filter.equipment === null ? "chip active" : "chip"} onClick={() => update({ equipment: null })}>
            Kaikki välineet
          </button>
          {EQUIPMENT_OPTIONS.map((eq) => (
            <button key={eq} className={filter.equipment === eq ? "chip active" : "chip"} onClick={() => update({ equipment: eq })}>
              {capitalize(eq)}
            </button>
          ))}
        </div>
        {isFilterActive(filter) && (
          <button className="link small" onClick={() => setFilter(EMPTY_FILTER)}>
            Tyhjennä haku ja suodattimet
          </button>
        )}
        <ul>
          {groups.flatMap((g) => [
            <li key={`ryhma-${g.muscleGroup}`} className="group-heading">
              {g.muscleGroup}
            </li>,
            ...g.exercises.map((e) => (
              <li key={e.slug}>
                <button className={e.slug === exercise.slug ? "item active" : "item"} onClick={() => setSelected(e.slug)}>
                  <span className="item-name">{e.name}</span>
                  <span className="item-meta">{e.equipment}</span>
                </button>
              </li>
            )),
          ])}
          {filtered.length === 0 && <li className="muted empty">Ei hakutuloksia.</li>}
        </ul>
      </aside>

      <section className="exercise-detail">
        <header>
          <h2>{exercise.name}</h2>
          <p className="muted">
            {exercise.muscles} · {exercise.equipment}
          </p>
        </header>
        <ExerciseViewer animation={ANIMATIONS[exercise.animation]} />
        <div className="instructions">
          <div>
            <h3>Suoritus</h3>
            <ol>
              {exercise.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
          <div>
            <h3>Vinkit</h3>
            <ul>
              {exercise.tips.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            <p className="legend">
              <span className="swatch" /> Korostettu = pääasiassa työskentelevät lihakset
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
