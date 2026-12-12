import { useCallback, useEffect, useState } from "react";
import ExerciseViewer from "../../components/ExerciseViewer";
import { STRETCH_ANIMATIONS } from "../../anim/stretchAnimations";
import type { StretchArea } from "../../data/stretches";
import {
  compareResults,
  DEFAULT_WEIGHTS,
  listMobilityResults,
  MOBILITY_TESTS,
  nextTestDate,
  retestDue,
  saveMobilityResult,
  suggestsAnteriorTilt,
  weightsFromAnswers,
  type MobilityAnswers,
  type MobilityResult,
} from "../../stretching/mobility";
import { addProgramExercise, type Program } from "../../training/repo";
import { formatLong, formatShort, todayIso } from "../../training/dates";
import "./stretching.css";

export const DISCLAIMER =
  "Testit ovat suuntaa antavia eivätkä ole diagnoosi. Jos venyttely tai testi sattuu, tai selkä- tai lonkkakipu jatkuu, kannattaa käydä fysioterapeutilla.";

const describeWeights = (w: Partial<Record<StretchArea, number>>) =>
  (Object.entries(w) as [StretchArea, number][])
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([a]) => a)
    .join(", ");

/** Lisää pakaranoston ja lankun ohjelman päiviin, joista ne puuttuvat (enintään kaksi päivää). */
async function addCoreWork(program: Program) {
  const add = [
    { slug: "pakaranosto", values: { sets: 3, repsMin: 10, repsMax: 15, weightKg: null, restSec: 60 } },
    { slug: "lankku", values: { sets: 3, repsMin: 30, repsMax: 45, weightKg: null, restSec: 60 } },
  ];
  let changed = 0;
  for (const day of program.days.slice(0, 2)) {
    for (const a of add) {
      if (day.exercises.some((e) => e.slug === a.slug)) continue;
      await addProgramExercise(day, a.slug, a.values);
      changed++;
    }
  }
  return changed;
}

/** Liikkuvuustestien yhteenveto ja ohjattu testi (#64). */
export default function MobilityPanel({ program, onWeights }: { program: Program | null; onWeights: (w: Partial<Record<StretchArea, number>>) => void }) {
  const [results, setResults] = useState<MobilityResult[]>([]);
  const [testing, setTesting] = useState(false);
  const [added, setAdded] = useState<number | null>(null);

  const load = useCallback(() => {
    listMobilityResults()
      .then((r) => {
        setResults(r);
        onWeights(r[0] ? weightsFromAnswers(r[0].answers) : DEFAULT_WEIGHTS);
      })
      .catch(() => undefined);
  }, [onWeights]);
  useEffect(load, [load]);

  const [last, prev] = results;
  const tilt = last ? suggestsAnteriorTilt(last.answers) : false;
  const changes = last && prev ? compareResults(prev.answers, last.answers) : [];

  return (
    <section className="panel">
      <h3>Liikkuvuustesti</h3>
      {!last ? (
        <p>
          Viisi lyhyttä itsetestiä kertoo, mitkä alueet ovat kireitä, ja venyttelyrutiinit painottuvat niiden mukaan. Ilman testiä rutiinit painottavat
          istumatyön tyypillisiä alueita: lonkankoukistajat, rintaranka, rinta ja niska.
        </p>
      ) : (
        <>
          <p>
            Viimeisin testi {formatLong(last.date)}. Painotetaan: <strong>{describeWeights(weightsFromAnswers(last.answers)) || "ei erityisiä kireyksiä"}</strong>.
          </p>
          {changes.length > 0 && (
            <p className="small">
              Muutos edelliseen ({formatShort(prev.date)}):{" "}
              {changes.map((c) => `${c.area} ${c.change < 0 ? "parani" : "kiristyi"}`).join(", ")}.
            </p>
          )}
          {tilt && (
            <div className="banner info">
              <span>
                Lonkankoukistajat ja lantion asento viittaavat lantion etukallistumaan. Tänään-näkymä ehdottaa Lantion asento -rutiinia, ja ohjelmaan
                kannattaa lisätä pakara- ja vatsaliikkeitä.
              </span>
              {program && added === null && (
                <button className="btn" onClick={() => addCoreWork(program).then(setAdded)}>
                  Lisää pakaranosto ja lankku ohjelmaan
                </button>
              )}
              {added !== null && <span>{added > 0 ? `✓ Lisätty ${added} liikettä.` : "Liikkeet ovat jo ohjelmassa."}</span>}
            </div>
          )}
          {retestDue(last, todayIso()) ? (
            <p className="done-note">Uusintatestin aika: edellisestä on yli 4 viikkoa.</p>
          ) : (
            <p className="muted small">Seuraava testi noin {formatShort(nextTestDate(last))}.</p>
          )}
        </>
      )}
      <div className="row">
        <button className="btn primary" onClick={() => setTesting(true)}>
          {last ? "Tee testi uudelleen" : "Tee liikkuvuustesti"}
        </button>
      </div>
      <p className="disclaimer">{DISCLAIMER}</p>
      {testing && (
        <MobilityTest
          onClose={(saved) => {
            setTesting(false);
            if (saved) load();
          }}
        />
      )}
    </section>
  );
}

/** Ohjattu testi: jokaisesta testistä animaatio, ohje ja vastausvaihtoehdot napeilla. */
function MobilityTest({ onClose }: { onClose: (saved: boolean) => void }) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<MobilityAnswers>({});
  const [error, setError] = useState<string | null>(null);
  const test = MOBILITY_TESTS[i];
  const last = i === MOBILITY_TESTS.length - 1;

  async function finish(a: MobilityAnswers) {
    if (Object.keys(a).length === 0) return onClose(false);
    try {
      await saveMobilityResult(a);
      onClose(true);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }

  const next = (a: MobilityAnswers) => (last ? finish(a) : setI(i + 1));

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose(false)}>
      <div className="modal" role="dialog" aria-label="Liikkuvuustesti">
        <div className="modal-head">
          <div>
            <p className="eyebrow">
              Testi {i + 1}/{MOBILITY_TESTS.length} · {test.about}
            </p>
            <h2>{test.name}</h2>
          </div>
          <button className="btn" onClick={() => onClose(false)}>
            Sulje
          </button>
        </div>
        <div className="mobility-test">
          <ExerciseViewer animation={STRETCH_ANIMATIONS[test.animation]} holdSeconds={4} />
          <div>
            <ol>
              {test.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <strong>{test.question}</strong>
            <div className="test-options">
              {test.options.map((o) => (
                <button
                  key={o.id}
                  className={answers[test.id] === o.id ? "card-option active" : "card-option"}
                  onClick={() => {
                    const a = { ...answers, [test.id]: o.id };
                    setAnswers(a);
                    next(a);
                  }}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <div className="row">
              {i > 0 && (
                <button className="btn" onClick={() => setI(i - 1)}>
                  Edellinen
                </button>
              )}
              <button className="btn" onClick={() => next(answers)}>
                Ohita tämä testi
              </button>
              <button className="btn" onClick={() => finish(answers)}>
                {Object.keys(answers).length ? "Lopeta ja tallenna" : "Ohita testit"}
              </button>
            </div>
            {error && <p className="error">{error}</p>}
          </div>
        </div>
        <p className="disclaimer">{DISCLAIMER}</p>
      </div>
    </div>
  );
}
