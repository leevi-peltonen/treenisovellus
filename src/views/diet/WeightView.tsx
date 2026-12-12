import { useCallback, useEffect, useState } from "react";
import { TEMPLATES, type CompleteProfile, type Targets } from "../../diet/calc";
import { deleteWeight, listWeights, saveDietProfile, saveWeight } from "../../diet/repo";
import { movingAverage, suggestAdjustment, weeklyTrend, type WeightEntry } from "../../diet/weight";
import { daysBetween, formatShort, todayIso } from "../../training/dates";
import { fmtNum } from "../../training/format";
import { ConfirmButton, NumInput } from "../training/shared";

const W = 640;
const H = 240;
const PAD = { l: 44, r: 16, t: 14, b: 28 };

/** Painokaavio: punnitukset pisteinä, 7 päivän liukuva keskiarvo viivana. */
function WeightChart({ entries }: { entries: WeightEntry[] }) {
  const avg = movingAverage(entries);
  const all = entries.map((e) => e.kg);
  const step = Math.max(...all) - Math.min(...all) > 6 ? 2 : Math.max(...all) - Math.min(...all) > 2.5 ? 1 : 0.5;
  const lo = Math.floor((Math.min(...all) - 0.3) / step) * step;
  const hi = Math.ceil((Math.max(...all) + 0.3) / step) * step;
  const first = entries[0].date;
  const span = Math.max(1, daysBetween(first, entries[entries.length - 1].date));
  const x = (d: string) => PAD.l + (daysBetween(first, d) / span) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step).filter((_, i, a) => a.length <= 7 || i % 2 === 0);

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Paino ja liukuva keskiarvo">
        {ticks.map((t) => (
          <g key={t} className="grid">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end">
              {fmtNum(t)}
            </text>
          </g>
        ))}
        <text className="axis-label" x={PAD.l} y={H - 8}>
          {formatShort(first)}
        </text>
        {entries.length > 1 && (
          <text className="axis-label" x={W - PAD.r} y={H - 8} textAnchor="end">
            {formatShort(entries[entries.length - 1].date)}
          </text>
        )}
        <g className="s2 raw">
          {entries.map((e) => (
            <circle key={e.date} cx={x(e.date)} cy={y(e.kg)} r={3.5} className="dot">
              <title>
                {formatShort(e.date)}: {fmtNum(e.kg)} kg
              </title>
            </circle>
          ))}
        </g>
        {entries.length > 1 && (
          <g className="s1">
            <polyline fill="none" strokeWidth={2.5} points={entries.map((e, i) => `${x(e.date)},${y(avg[i])}`).join(" ")} />
          </g>
        )}
      </svg>
      <div className="legend-row">
        <span>
          <i className="key s1" /> 7 päivän keskiarvo
        </span>
        <span>
          <i className="key dot-key" /> punnitus
        </span>
      </div>
    </div>
  );
}

/** Painonseuranta: kirjaus, kaavio, trendi ja kaloritavoitteen automaattinen korjausehdotus. */
export default function WeightView({
  profile,
  targets,
  onProfileChanged,
}: {
  profile: CompleteProfile;
  targets: Targets;
  onProfileChanged: () => void;
}) {
  const today = todayIso();
  const [entries, setEntries] = useState<WeightEntry[]>([]);
  const [date, setDate] = useState(today);
  const [kg, setKg] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await listWeights();
      setEntries(list);
      setKg((cur) => cur ?? list[list.length - 1]?.kg ?? profile.weightKg);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }, [profile.weightKg]);
  useEffect(() => {
    load();
  }, [load]);

  async function save() {
    if (!kg) return;
    await saveWeight(date, kg);
    await load();
    onProfileChanged();
  }

  async function remove(d: string) {
    await deleteWeight(d);
    await load();
    onProfileChanged();
  }

  async function applyAdjust(delta: number) {
    await saveDietProfile({ ...profile, kcalAdjust: profile.kcalAdjust + delta, adjustedOn: today });
    onProfileChanged();
  }

  const trend = weeklyTrend(entries, today);
  const suggestion = suggestAdjustment(trend, targets.rate, profile.kcalAdjust, profile.adjustedOn, today);
  const recent = entries.slice(-120);
  const avg = movingAverage(entries);
  const fmtRate = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${fmtNum(Math.abs(r), 2)} kg/vk`;

  return (
    <div className="weight-view">
      {error && <p className="error">{error}</p>}
      <div className="weight-layout">
        <div>
          <div className="panel">
            <h3>Kirjaa paino</h3>
            <div className="row">
              <label>
                Päivä <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} />
              </label>
              <label>
                Paino <NumInput label="Paino" value={kg} onCommit={setKg} /> kg
              </label>
              <button className="btn primary" onClick={save} disabled={!kg}>
                Tallenna
              </button>
            </div>
            <p className="hint-text">Punnitse aamulla ennen aamupalaa. Uusin paino päivittää kaloritavoitteen automaattisesti.</p>
          </div>

          {suggestion && (
            <div className="banner">
              <div>
                <strong>Painon kehitys poikkeaa tavoitteesta</strong>
                <div className="sub">
                  Trendi {fmtRate(suggestion.actual)}, tavoite {fmtRate(suggestion.target)}. Kulutuksesi on todennäköisesti laskettua{" "}
                  {suggestion.delta > 0 ? "suurempi" : "pienempi"}, joten sovellus ehdottaa {suggestion.delta > 0 ? "lisäämään" : "vähentämään"}{" "}
                  {Math.abs(suggestion.delta)} kcal päivässä.
                </div>
              </div>
              <button className="btn primary" onClick={() => applyAdjust(suggestion.delta)}>
                {suggestion.delta > 0 ? "+" : "−"}
                {Math.abs(suggestion.delta)} kcal
              </button>
            </div>
          )}

          <div className="panel">
            <header className="row">
              <h3>Painon kehitys</h3>
            </header>
            {entries.length === 0 ? (
              <p className="muted">Ei vielä punnituksia.</p>
            ) : (
              <>
                <WeightChart entries={recent} />
                <p className="hint-text">
                  {trend === null
                    ? "Trendi lasketaan, kun punnituksia on vähintään viisi parin viikon ajalta."
                    : `Trendi viimeiset 3 viikkoa: ${fmtRate(trend)}. Tavoite (${TEMPLATES[profile.goal].label.toLowerCase()}): ${fmtRate(targets.rate)}.`}
                </p>
              </>
            )}
          </div>
        </div>

        <aside className="panel weight-list">
          <h3>Punnitukset</h3>
          {profile.kcalAdjust !== 0 && (
            <p className="small">
              Kaloritavoitetta on korjattu {profile.kcalAdjust > 0 ? "+" : "−"}
              {Math.abs(profile.kcalAdjust)} kcal painon kehityksen perusteella.{" "}
              <button className="link small" onClick={() => applyAdjust(-profile.kcalAdjust)}>
                Nollaa
              </button>
            </p>
          )}
          <ul>
            {entries
              .map((e, i) => ({ ...e, avg: avg[i] }))
              .reverse()
              .slice(0, 30)
              .map((e) => (
                <li key={e.date}>
                  <span>{formatShort(e.date)}</span>
                  <strong>{fmtNum(e.kg)} kg</strong>
                  <span className="sub">ka. {fmtNum(e.avg)}</span>
                  <ConfirmButton className="icon-btn" question="Poista?" onConfirm={() => remove(e.date)}>
                    ×
                  </ConfirmButton>
                </li>
              ))}
          </ul>
          {entries.length > 30 && <p className="sub">Näytetään 30 uusinta.</p>}
        </aside>
      </div>
    </div>
  );
}
