import { useState } from "react";
import { EXERCISES, MUSCLE_GROUPS } from "../../data/exercises";
import { alternativesFor, GOAL_INFO, LEVEL_INFO } from "../../training/generator";
import { canDo, EQUIPMENT_LABELS, metaFor, type Equipment } from "../../training/meta";
import { WEEKDAY_SHORT, formatShort } from "../../training/dates";
import {
  addDay,
  addProgramExercise,
  deleteDay,
  deleteProgram,
  deleteProgramExercise,
  moveDay,
  moveProgramExercise,
  renameDay,
  renameProgram,
  setActiveProgram,
  setProgramWeekdays,
  updateProgramExercise,
  type Program,
  type ProgramDay,
  type ProgramExercise,
  type ProgramSummary,
} from "../../training/repo";
import { repRange } from "../../training/generator";
import { ConfirmButton, ExerciseLink, NumInput, exerciseName } from "./shared";

/** Ohjelman tarkastelu ja säätö. Kaikki on valmiiksi täytetty, säätäminen on vapaaehtoista. */
export default function ProgramEditor({
  program,
  programs,
  onChanged,
  onSelect,
  onNew,
}: {
  program: Program;
  programs: ProgramSummary[];
  onChanged: () => void;
  onSelect: (id: number) => void;
  onNew: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const run = (p: Promise<unknown>) =>
    p.then(() => {
      setError(null);
      onChanged();
    }).catch((e) => setError(String(e?.message ?? e)));
  const [name, setName] = useState(program.name);
  const [newDay, setNewDay] = useState("");

  const toggleWeekday = (d: number) => {
    const w = program.weekdays.includes(d) ? program.weekdays.filter((x) => x !== d) : [...program.weekdays, d];
    if (w.length) run(setProgramWeekdays(program.id, w));
  };

  return (
    <div className="program-editor">
      {error && <p className="error">{error}</p>}
      <section className="program-head">
        <div className="row">
          <select value={program.id} onChange={(e) => onSelect(Number(e.target.value))} aria-label="Valitse ohjelma">
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.isActive ? "● " : ""}
                {p.name}
              </option>
            ))}
          </select>
          <button className="btn primary" onClick={onNew}>
            + Luo uusi ohjelma
          </button>
        </div>

        <div className="row">
          <input
            key={program.id}
            className="title-input"
            defaultValue={program.name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name !== program.name && run(renameProgram(program.id, name.trim()))}
            aria-label="Ohjelman nimi"
          />
          {program.isActive ? (
            <span className="badge">Aktiivinen</span>
          ) : (
            <button className="btn" onClick={() => run(setActiveProgram(program.id))}>
              Aseta aktiiviseksi
            </button>
          )}
          <ConfirmButton question="Poistetaanko ohjelma? Kirjatut treenit säilyvät." onConfirm={() => run(deleteProgram(program.id))}>
            Poista ohjelma
          </ConfirmButton>
        </div>

        <p className="muted">
          {program.level && LEVEL_INFO[program.level].label}
          {program.goal && ` · ${GOAL_INFO[program.goal].label}`}
          {` · jakso alkoi ${formatShort(program.startDate)}, ${program.blockWeeks} viikkoa`}
          {program.equipment.length > 0 && ` · ${program.equipment.map((e) => EQUIPMENT_LABELS[e as Equipment] ?? e).join(", ")}`}
        </p>

        <div className="row">
          <span>Treenipäivät:</span>
          <div className="weekdays">
            {WEEKDAY_SHORT.map((label, i) => (
              <button key={label} className={program.weekdays.includes(i + 1) ? "chip active" : "chip"} onClick={() => toggleWeekday(i + 1)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {program.days.map((day, di) => (
        <DayCard
          key={day.id}
          day={day}
          program={program}
          first={di === 0}
          last={di === program.days.length - 1}
          run={run}
        />
      ))}

      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (newDay.trim()) run(addDay(program, newDay.trim())).then(() => setNewDay(""));
        }}
      >
        <input value={newDay} onChange={(e) => setNewDay(e.target.value)} placeholder="Uuden päivän nimi, esim. Kädet" />
        <button className="btn" type="submit" disabled={!newDay.trim()}>
          + Lisää päivä
        </button>
      </form>
    </div>
  );
}

function DayCard({
  day,
  program,
  first,
  last,
  run,
}: {
  day: ProgramDay;
  program: Program;
  first: boolean;
  last: boolean;
  run: (p: Promise<unknown>) => Promise<unknown>;
}) {
  const [name, setName] = useState(day.name);
  const [adding, setAdding] = useState("");

  const add = (slug: string) => {
    const [repsMin, repsMax] = repRange(slug, program.level ?? "aloittelija", program.goal ?? "lihasmassa", metaFor(slug).compound);
    run(addProgramExercise(day, slug, { sets: 3, repsMin, repsMax, weightKg: null, restSec: metaFor(slug).compound ? 120 : 75 }));
    setAdding("");
  };

  return (
    <section className="day-card">
      <header>
        <input
          className="title-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== day.name && run(renameDay(day.id, name.trim()))}
          aria-label="Päivän nimi"
        />
        <button className="btn" disabled={first} onClick={() => run(moveDay(program, day.id, -1))} aria-label="Siirrä ylös">
          ↑
        </button>
        <button className="btn" disabled={last} onClick={() => run(moveDay(program, day.id, 1))} aria-label="Siirrä alas">
          ↓
        </button>
        <ConfirmButton question="Poistetaanko päivä?" onConfirm={() => run(deleteDay(day.id))}>
          Poista päivä
        </ConfirmButton>
      </header>

      <table className="program-table">
        <thead>
          <tr>
            <th>Liike</th>
            <th>Sarjat</th>
            <th>Toistot / s</th>
            <th title="Käytetään vain ensimmäisellä kerralla, sen jälkeen sovellus laskee painot itse">Aloituspaino kg</th>
            <th>Lepo s</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {day.exercises.map((e, i) => (
            <ExerciseRow key={e.id} e={e} day={day} program={program} first={i === 0} last={i === day.exercises.length - 1} run={run} />
          ))}
        </tbody>
      </table>

      <select value={adding} onChange={(e) => e.target.value && add(e.target.value)} aria-label="Lisää liike">
        <option value="">+ Lisää liike…</option>
        {MUSCLE_GROUPS.map((g) => (
          <optgroup key={g} label={g}>
            {EXERCISES.filter((x) => x.muscleGroup === g).map((x) => (
              <option key={x.slug} value={x.slug}>
                {x.name}
                {!canDo(x, program.equipment) ? " (ei välineitä)" : ""}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </section>
  );
}

function ExerciseRow({
  e,
  day,
  program,
  first,
  last,
  run,
}: {
  e: ProgramExercise;
  day: ProgramDay;
  program: Program;
  first: boolean;
  last: boolean;
  run: (p: Promise<unknown>) => Promise<unknown>;
}) {
  const save = (patch: Partial<ProgramExercise>) => run(updateProgramExercise({ ...e, ...patch }));
  const alternatives = alternativesFor(e.slug, program.equipment);
  const weighted = metaFor(e.slug).load !== "kehonpaino";
  return (
    <tr>
      <td>
        <ExerciseLink slug={e.slug} />
        {alternatives.length > 0 && (
          <select className="swap" value="" onChange={(ev) => ev.target.value && save({ slug: ev.target.value })} aria-label="Vaihda liike">
            <option value="">⇄ Vaihda…</option>
            {alternatives.map((a) => (
              <option key={a} value={a}>
                {exerciseName(a)}
              </option>
            ))}
          </select>
        )}
      </td>
      <td>
        <NumInput commitOnBlur value={e.sets} onCommit={(n) => n && save({ sets: Math.round(n) })} label="Sarjat" />
      </td>
      <td className="range">
        <NumInput commitOnBlur value={e.repsMin} onCommit={(n) => n && save({ repsMin: Math.round(n) })} label="Toistot alaraja" />
        –
        <NumInput commitOnBlur value={e.repsMax} onCommit={(n) => n && save({ repsMax: Math.round(n) })} label="Toistot yläraja" />
      </td>
      <td>
        {weighted ? (
          <NumInput commitOnBlur value={e.weightKg} onCommit={(n) => save({ weightKg: n })} label="Aloituspaino" />
        ) : (
          <span className="muted">kehonpaino</span>
        )}
      </td>
      <td>
        <NumInput commitOnBlur value={e.restSec} onCommit={(n) => n && save({ restSec: Math.round(n) })} label="Lepo sekunteina" />
      </td>
      <td className="actions">
        <button className="btn" disabled={first} onClick={() => run(moveProgramExercise(day, e.id, -1))} aria-label="Siirrä ylös">
          ↑
        </button>
        <button className="btn" disabled={last} onClick={() => run(moveProgramExercise(day, e.id, 1))} aria-label="Siirrä alas">
          ↓
        </button>
        <ConfirmButton className="btn" question="Poista?" onConfirm={() => run(deleteProgramExercise(e.id))}>
          ✕
        </ConfirmButton>
      </td>
    </tr>
  );
}
