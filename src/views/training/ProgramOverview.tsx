import type { ReactNode } from "react";
import { daysBetween, formatShort, todayIso, WEEKDAY_SHORT } from "../../training/dates";
import { GOAL_INFO, LEVEL_INFO } from "../../training/generator";
import { EQUIPMENT_LABELS, type Equipment } from "../../training/meta";
import { deleteProgram, setActiveProgram, type Program, type ProgramSummary } from "../../training/repo";
import { fmtRange } from "../../training/format";
import { ConfirmButton, ExerciseLink } from "./shared";

/**
 * Ohjelma luettavana (#112). Sovellus pitää ohjelman ajan tasalla itse, joten muokkain avataan
 * vasta Muokkaa-napista, ja ohjelmien vaihto, uusi ohjelma ja poisto ovat ⋯-valikossa.
 */
export default function ProgramOverview({
  program,
  programs,
  balance,
  run,
  onEdit,
  onSelect,
  onNew,
}: {
  program: Program;
  programs: ProgramSummary[];
  /** Sarjat viikossa -rivi (sama kuin muokkaimessa). */
  balance: ReactNode;
  run: (p: Promise<unknown>) => Promise<unknown>;
  onEdit: () => void;
  onSelect: (id: number) => void;
  onNew: () => void;
}) {
  const week = Math.min(program.blockWeeks, Math.floor(daysBetween(program.startDate, todayIso()) / 7) + 1);
  const others = programs.filter((p) => p.id !== program.id);

  return (
    <div className="program-overview">
      <section className="panel program-summary">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h3>
              {program.name} {!program.isActive && <span className="badge muted-badge">Ei käytössä</span>}
            </h3>
            <p className="muted small">
              {[
                // Generoidun ohjelman nimessä on jo taso ja tavoite; ei toisteta niitä.
                program.level && !program.name.includes(LEVEL_INFO[program.level].label) && LEVEL_INFO[program.level].label,
                program.goal && !program.name.includes(GOAL_INFO[program.goal].label) && GOAL_INFO[program.goal].label,
                `jakso alkoi ${formatShort(program.startDate)}, viikko ${Math.max(1, week)}/${program.blockWeeks}`,
                program.weekdays.map((d) => WEEKDAY_SHORT[d - 1]).join(", "),
                program.equipment.length > 0 && program.equipment.map((e) => EQUIPMENT_LABELS[e as Equipment] ?? e).join(", "),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {program.isActive && <p className="muted small">Sovellus nostaa painoja, keventää ja ehdottaa uutta jaksoa itse.</p>}
          </div>
          <div className="row" style={{ margin: 0 }}>
            {!program.isActive && (
              <button className="btn primary" onClick={() => run(setActiveProgram(program.id))}>
                Ota käyttöön
              </button>
            )}
            <button className="btn" onClick={onEdit}>
              Muokkaa
            </button>
            <details className="menu">
              <summary className="btn" aria-label="Lisää toimintoja">
                ⋯
              </summary>
              <div className="menu-panel">
                <button className="menu-item" onClick={onNew}>
                  + Luo uusi ohjelma
                </button>
                {others.length > 0 && <span className="menu-label muted small">Näytä toinen ohjelma</span>}
                {others.map((p) => (
                  <button key={p.id} className="menu-item" onClick={() => onSelect(p.id)}>
                    {p.isActive ? "● " : ""}
                    {p.name}
                  </button>
                ))}
                <ConfirmButton className="btn danger menu-item" question="Poistetaanko ohjelma? Kirjatut treenit säilyvät." onConfirm={() => run(deleteProgram(program.id))}>
                  Poista ohjelma
                </ConfirmButton>
              </div>
            </details>
          </div>
        </div>
      </section>

      <div className="overview-days">
        {program.days.map((day) => (
          <section key={day.id} className="panel">
            <h3>{day.name}</h3>
            {day.exercises.length === 0 ? (
              <p className="muted">Päivässä ei ole liikkeitä.</p>
            ) : (
              <ul className="home-plan">
                {day.exercises.map((ex) => (
                  <li key={ex.id}>
                    <ExerciseLink slug={ex.slug} />
                    <span className="muted small">
                      {ex.sets} × {fmtRange(ex.slug, ex.repsMin, ex.repsMax)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {balance}
    </div>
  );
}
