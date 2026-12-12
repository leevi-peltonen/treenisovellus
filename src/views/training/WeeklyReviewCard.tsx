import { useCallback, useState } from "react";
import { addDays, formatShort, todayIso, weekStart } from "../../training/dates";
import { allSets, getSetting, setSetting, type Program, type WorkoutSummary } from "../../training/repo";
import { buildReview, reviewHasContent } from "../../training/review";
import { dailyTotals, listWeights } from "../../diet/repo";
import { fmtKg, fmtNum, fmtVolume } from "../../training/format";
import { unitLabel } from "../../training/meta";
import { exerciseName, useAsync } from "./shared";

const DISMISS_KEY = "review.dismissed";

/** Viime viikon katsaus Tänään-näkymän yläosassa (#50). Näkyy, kunnes käyttäjä sulkee sen. */
export default function WeeklyReviewCard({ program, workouts }: { program: Program; workouts: WorkoutSummary[] }) {
  const week = addDays(weekStart(todayIso()), -7);
  const [closed, setClosed] = useState(false);
  const { data } = useAsync(
    useCallback(async () => {
      if ((await getSetting(DISMISS_KEY)) === week) return null;
      const [rows, kcal, weights] = await Promise.all([allSets(), dailyTotals(addDays(week, -7), addDays(week, 6)), listWeights()]);
      return buildReview({
        week,
        rows,
        workoutDates: workouts.map((w) => w.date),
        program,
        kcal: new Map([...kcal].map(([d, m]) => [d, m.kcal])),
        weights,
      });
    }, [week, workouts, program]),
  );

  if (closed || !data || !reviewHasContent(data)) return null;
  const r = data;
  const change = r.volumeChange;

  return (
    <section className="panel review">
      <header className="row">
        <h3>
          Viikkokatsaus {formatShort(r.week)}–{formatShort(addDays(r.week, 6))}
        </h3>
        <button
          className="btn small"
          onClick={() => {
            setClosed(true);
            setSetting(DISMISS_KEY, week).catch(console.error);
          }}
          aria-label="Sulje viikkokatsaus"
        >
          Sulje
        </button>
      </header>
      <div className="review-stats">
        <div>
          <span className="muted small">Treenit</span>
          <strong>{r.planned > 0 ? `${r.done} / ${r.planned}` : r.done}</strong>
          <span className="muted small">
            {r.planned === 0 ? "ohjelma ei vielä ollut käynnissä" : r.done >= r.planned ? "kaikki tehty" : "tehty / suunniteltu"}
          </span>
        </div>
        <div>
          <span className="muted small">Volyymi</span>
          <strong>{fmtVolume(r.volume)}</strong>
          <span className="muted small">
            {change === null ? "ei vertailuviikkoa" : `${change >= 0 ? "+" : "−"}${fmtNum(Math.abs(change) * 100, 0)} % edellisestä viikosta`}
          </span>
        </div>
        {r.kcalAvg !== null && (
          <div>
            <span className="muted small">Kalorit keskimäärin</span>
            <strong>{fmtNum(r.kcalAvg, 0)} kcal</strong>
            <span className="muted small">{r.kcalDays} päivää kirjattu</span>
          </div>
        )}
        {r.weightAvg !== null && (
          <div>
            <span className="muted small">Paino keskimäärin</span>
            <strong>{fmtKg(r.weightAvg)}</strong>
            <span className="muted small">
              {r.weightChange === null ? "ei vertailuviikkoa" : `${r.weightChange >= 0 ? "+" : "−"}${fmtNum(Math.abs(r.weightChange))} kg edellisestä viikosta`}
            </span>
          </div>
        )}
      </div>
      {r.records.length > 0 && (
        <p className="review-records">
          🏆 Uudet ennätykset:{" "}
          {r.records
            .map((x) => `${exerciseName(x.slug)} ${x.kind === "toistot" ? `${x.value} ${unitLabel(x.slug)}` : fmtKg(x.value)}${x.kind === "1rm" ? " (arvioitu maksimi)" : ""}`)
            .join(", ")}
        </p>
      )}
    </section>
  );
}
