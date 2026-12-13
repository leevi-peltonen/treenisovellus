import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import ExerciseViewer from "../components/ExerciseViewer";
import { ANIMATIONS } from "../anim/animations";
import { EXERCISES, MUSCLE_GROUPS } from "../data/exercises";
import { groupByMuscle } from "../data/exerciseGroups";
import { EMPTY_FILTER, equipmentOptions, filterExercises, isFilterActive, type ExerciseFilter } from "../data/exerciseFilter";
import StretchBrowser from "./stretching/StretchBrowser";
import { customExercises, type CustomExercise } from "../data/customExercises";
import { deleteCustomExercise, syncExercises } from "../exerciseStore";
import CustomExerciseForm from "./exercises/CustomExerciseForm";
import { ConfirmButton, useAsync } from "./training/shared";
import { AVOID_KINDS, AVOID_LABEL, listAvoided, setAvoided } from "../training/prefs";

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
  const [custom, setCustom] = useState<CustomExercise[]>(() => [...customExercises()]);
  const [mode, setMode] = useState<"view" | "new" | "edit">("view");
  const [error, setError] = useState<string | null>(null);
  const [prefVersion, setPrefVersion] = useState(0);
  const avoided = useAsync(useCallback(() => listAvoided(), []), prefVersion);

  // Omat liikkeet (#11) ladataan tietokannasta liikepankin synkronoinnin yhteydessä.
  useEffect(() => {
    syncExercises()
      .then(() => setCustom([...customExercises()]))
      .catch((e) => console.error("Omien liikkeiden lataus epäonnistui", e));
  }, []);

  const all = useMemo(() => [...EXERCISES, ...custom], [custom]);
  const equipmentChoices = useMemo(() => equipmentOptions(all), [all]);
  const filtered = useMemo(() => filterExercises(all, filter), [all, filter]);
  const groups = useMemo(() => groupByMuscle(filtered), [filtered]);
  const update = (change: Partial<ExerciseFilter>) => setFilter((f) => ({ ...f, ...change }));

  const exercise = all.find((e) => e.slug === selected) ?? EXERCISES[0];
  const own = custom.find((e) => e.slug === exercise.slug);

  const refreshCustom = (slug?: string) => {
    setCustom([...customExercises()]);
    if (slug) setSelected(slug);
    setMode("view");
  };

  async function remove(ex: CustomExercise) {
    setError(null);
    try {
      await deleteCustomExercise(ex.id);
      setSelected(EXERCISES[0].slug);
      refreshCustom();
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }

  return (
    <div className="exercises">
      <aside className="exercise-list">
        {/* Oma liike on harvinainen toiminto: pieni nappi vaihtimen vieressä jättää listalle tilaa. */}
        <div className="list-head">
          {switcher}
          <button
            className="btn small-btn"
            onClick={() => {
              setError(null);
              setMode("new");
            }}
          >
            + Oma liike
          </button>
        </div>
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
        {/* Välinesuodatin valikkona (#112): listaan mahtuu enemmän liikkeitä pienessä ikkunassa. */}
        <select aria-label="Väline" value={filter.equipment ?? ""} onChange={(e) => update({ equipment: e.target.value || null })}>
          <option value="">Kaikki välineet</option>
          {equipmentChoices.map((eq) => (
            <option key={eq} value={eq}>
              {capitalize(eq)}
            </option>
          ))}
        </select>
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
                <button
                  className={e.slug === exercise.slug && mode !== "new" ? "item active" : "item"}
                  onClick={() => {
                    setSelected(e.slug);
                    setMode("view");
                    setError(null);
                  }}
                >
                  <span className="item-name">
                    {e.name}
                    {e.slug.startsWith("oma-") && <span className="tag own">oma</span>}
                  </span>
                  <span className="item-meta">{e.equipment}</span>
                </button>
              </li>
            )),
          ])}
          {filtered.length === 0 && <li className="muted empty">Ei hakutuloksia.</li>}
        </ul>
      </aside>

      {mode === "new" && <CustomExerciseForm onSaved={refreshCustom} onCancel={() => setMode("view")} />}
      {mode === "edit" && own && <CustomExerciseForm key={own.id} existing={own} onSaved={refreshCustom} onCancel={() => setMode("view")} />}
      {mode === "view" && (
      <section className="exercise-detail">
        <header>
          <h2>{exercise.name}</h2>
          <p className="muted">
            {exercise.muscles || exercise.muscleGroup} · {exercise.equipment}
          </p>
          <div className="row avoid-row">
            <span className="muted">Uusissa ohjelmissa:</span>
            {AVOID_KINDS.map((k) => {
              const on = avoided.data?.find((a) => a.slug === exercise.slug)?.kind === k;
              return (
                <button
                  key={k}
                  className={on ? "chip active" : "chip"}
                  onClick={() =>
                    setAvoided(exercise.slug, on ? null : k)
                      .then(() => setPrefVersion((v) => v + 1))
                      .catch((e) => setError(String(e?.message ?? e)))
                  }
                >
                  {AVOID_LABEL[k]}
                </button>
              );
            })}
          </div>
          {own && (
            <div className="row">
              <button className="btn" onClick={() => setMode("edit")}>
                Muokkaa
              </button>
              <ConfirmButton question="Poistetaanko oma liike?" onConfirm={() => remove(own)}>
                Poista
              </ConfirmButton>
            </div>
          )}
          {error && <p className="error">{error}</p>}
        </header>
        {own ? (
          <div className="viewer-placeholder">
            <p>Omalle liikkeelle ei ole 3D-animaatiota.</p>
            <p className="muted">Suoritusohje on alla.</p>
          </div>
        ) : (
          <ExerciseViewer animation={ANIMATIONS[exercise.animation]} />
        )}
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
            {!own && (
              <p className="legend">
                <span className="swatch" /> Korostettu = pääasiassa työskentelevät lihakset
              </p>
            )}
          </div>
        </div>
      </section>
      )}
    </div>
  );
}
