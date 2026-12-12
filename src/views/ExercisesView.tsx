import { useMemo, useState } from "react";
import ExerciseViewer from "../components/ExerciseViewer";
import { ANIMATIONS } from "../anim/animations";
import { EXERCISES, MUSCLE_GROUPS, type MuscleGroup } from "../data/exercises";
import { groupByMuscle } from "../data/exerciseGroups";

export default function ExercisesView() {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<MuscleGroup | null>(null);
  const [selected, setSelected] = useState(EXERCISES[0].slug);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXERCISES.filter(
      (e) =>
        (!group || e.muscleGroup === group) &&
        (!q || e.name.toLowerCase().includes(q) || e.muscles.toLowerCase().includes(q) || e.equipment.toLowerCase().includes(q)),
    );
  }, [query, group]);
  const groups = useMemo(() => groupByMuscle(filtered), [filtered]);

  const exercise = EXERCISES.find((e) => e.slug === selected) ?? EXERCISES[0];

  return (
    <div className="exercises">
      <aside className="exercise-list">
        <input
          type="search"
          placeholder="Hae liikettä, lihasta tai välinettä…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chips">
          <button className={group === null ? "chip active" : "chip"} onClick={() => setGroup(null)}>
            Kaikki
          </button>
          {MUSCLE_GROUPS.map((g) => (
            <button key={g} className={group === g ? "chip active" : "chip"} onClick={() => setGroup(g)}>
              {g}
            </button>
          ))}
        </div>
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
