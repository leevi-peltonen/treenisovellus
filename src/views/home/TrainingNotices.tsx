import { useCallback, useState } from "react";
import { daysBetween, formatShort, todayIso } from "../../training/dates";
import { NEW_BLOCK_KEY, stalledExercises, startDeloadNow, type DayPlan, type WorkoutDraft } from "../../training/session";
import { BODY_GOAL_LABEL, STALL_LIMIT } from "../../training/adjust";
import { getSetting, setSetting, type Program, type WorkoutSummary } from "../../training/repo";
import { exerciseName, useAsync } from "../training/shared";

/**
 * Treenin ilmoitukset Tänään-sivun yläosassa: kesken jäänyt treeni, jakson vaihto, tauko,
 * kevennysviikko, tavoitteen vaihto ja jumittuneet liikkeet. Jokaisessa on valmis toiminto.
 */
export default function TrainingNotices({
  program,
  workouts,
  plan,
  draft,
  onResume,
  onNewBlock,
  onChanged,
}: {
  program: Program;
  workouts: WorkoutSummary[];
  plan: DayPlan | null;
  draft: WorkoutDraft | null;
  onResume: () => void;
  onNewBlock: (levelUp: boolean) => void;
  onChanged: () => void;
}) {
  const today = todayIso();
  const stalled = useAsync(useCallback(() => stalledExercises(program), [program]), workouts.length);
  // Kehon tavoitteen vaihto (#54) ehdottaa uutta jaksoa
  const [goalHandled, setGoalHandled] = useState(false);
  const goalPending = useAsync(useCallback(() => getSetting(NEW_BLOCK_KEY), []), program.id);
  const changedGoal = goalHandled ? null : goalPending.data;
  const deload = plan?.deload;
  const brk = plan?.breakInfo;

  // Jaksotus (#34): jakson lopussa ehdotetaan uutta jaksoa ja aloittelijalle tason nostoa.
  const weeksIn = Math.floor(daysBetween(program.startDate, today) / 7);
  const programWorkouts = workouts.filter((w) => w.programId === program.id).length;
  const blockDone = weeksIn >= program.blockWeeks;
  const levelUp = blockDone && program.level === "aloittelija" && programWorkouts >= program.weekdays.length * program.blockWeeks * 0.75;

  return (
    <>
      {draft && (
        <div className="banner">
          <span>
            Treeni <strong>{draft.dayName}</strong> on kesken.
          </span>
          <button className="btn primary" onClick={onResume}>
            Jatka treeniä
          </button>
        </div>
      )}

      {blockDone && (
        <div className="banner info">
          <span>
            {program.blockWeeks} viikon jakso on takana.{" "}
            {levelUp ? "Olet treenannut tasaisesti: on aika siirtyä keskitasolle." : "Uusi jakso vaihtaa apuliikkeet, painot jatkuvat historiasta."}
          </span>
          <button className="btn primary" onClick={() => onNewBlock(levelUp)}>
            {levelUp ? "Luo uusi jakso keskitasolla" : "Luo uusi jakso"}
          </button>
        </div>
      )}

      {brk && (
        <div className="banner info">
          <span>
            {brk.sessionsSince === 0
              ? `Edellisestä treenistä on ${brk.daysOff} päivää. Painot ovat noin ${brk.pct} % kevyempiä ja palaavat tauon edeltävälle tasolle 2–3 treenissä, kun toistot menevät läpi.`
              : `Paluu ${brk.daysOff} päivän tauolta: painot nousevat takaisin tauon edeltävälle tasolle.`}
          </span>
        </div>
      )}

      {deload?.active && (
        <div className="banner info deload">
          <span>
            <strong>Kevennysviikko</strong> {formatShort(deload.from)}–{formatShort(deload.to)}
            {deload.reason === "jumitus" ? " (aloitettu jumituksen takia)" : " (jakson viimeinen viikko)"}: noin 40 % vähemmän sarjoja ja 10 %
            kevyemmät painot. Ensi viikolla jatketaan kevennystä edeltäneistä painoista.
          </span>
        </div>
      )}

      {changedGoal && changedGoal !== "-" && (
        <div className="banner">
          <span>
            Tavoite vaihtui: {BODY_GOAL_LABEL[changedGoal as keyof typeof BODY_GOAL_LABEL] ?? changedGoal}. Uusi jakso tekee ohjelman uudelleen
            nykyisillä tiedoilla{changedGoal === "massa" ? " lihasmassatavoitteella" : ""}.
          </span>
          <div className="row">
            <button
              className="btn primary"
              onClick={() => {
                setGoalHandled(true);
                onNewBlock(false);
              }}
            >
              Aloita uusi jakso
            </button>
            <button
              className="btn"
              onClick={() => {
                setGoalHandled(true);
                setSetting(NEW_BLOCK_KEY, "").catch(console.error);
              }}
            >
              Ei nyt
            </button>
          </div>
        </div>
      )}

      {!deload?.active && stalled.data && stalled.data.length >= STALL_LIMIT && (
        <div className="banner">
          <span>
            {stalled.data.length} liikettä on jumittanut ({stalled.data.map(exerciseName).join(", ")}). Kevyt palautumisviikko nyt auttaa
            jatkamaan nousua.
          </span>
          <button
            className="btn primary"
            onClick={() =>
              startDeloadNow(program.id)
                .then(onChanged)
                .catch(console.error)
            }
          >
            Aloita kevennysviikko
          </button>
        </div>
      )}
    </>
  );
}
