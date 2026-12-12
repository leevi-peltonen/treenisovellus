import { useMemo, useState } from "react";
import { addDays, formatShort, todayIso, weekStart } from "../../training/dates";
import { allSets } from "../../training/repo";
import { exerciseSeries, personalRecords, weeklyVolume } from "../../training/stats";
import { fmtKg, fmtNum, fmtVolume } from "../../training/format";
import { isTimed, isWeighted, unitLabel } from "../../training/meta";
import { exerciseName, useAsync } from "./shared";
import MuscleMap from "../../components/MuscleMap";
import GoalsPanel from "./GoalsPanel";
import { targetRange, weeklyRegionSets } from "../../training/muscles";

const W = 640;
const H = 240;
const PAD = { l: 44, r: 90, t: 14, b: 28 };

/** Tasainen asteikko: askel 1, 2, 2,5 tai 5 × 10^k, neljä väliä. */
function niceScale(v: number): { max: number; step: number } {
  if (v <= 0) return { max: 10, step: 2.5 };
  const raw = v / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  return { max: Math.ceil(v / step) * step, step };
}

interface Series {
  key: string;
  label: string;
  cls: string;
  dashed?: boolean;
  values: number[];
}

/** Viivakaavio, yksi y-akseli. Hover näyttää pystyviivan ja arvot. */
function LineChart({ dates, series, unit }: { dates: string[]; series: Series[]; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const { max, step } = niceScale(Math.max(...series.flatMap((s) => s.values)));
  const min = 0;
  const n = dates.length;
  const x = (i: number) => PAD.l + (n === 1 ? (W - PAD.l - PAD.r) / 2 : (i / (n - 1)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - (v - min) / (max - min)) * (H - PAD.t - PAD.b);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const fmt = (v: number) => (unit === "kg" ? fmtKg(v) : `${fmtNum(v)} ${unit}`);

  return (
    <div className="chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={series.map((s) => s.label).join(" ja ")}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          let best = 0;
          for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
          setHover(best);
        }}
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t} className="grid">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end">
              {fmtNum(t)}
            </text>
          </g>
        ))}
        {[0, n - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
          <text key={i} className="axis-label" x={x(i)} y={H - 8} textAnchor={n === 1 ? "middle" : i === 0 ? "start" : "end"}>
            {formatShort(dates[i])}
          </text>
        ))}
        {hover !== null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} />}
        {series.map((s) => (
          <g key={s.key} className={s.cls}>
            <polyline fill="none" strokeWidth={2} strokeDasharray={s.dashed ? "6 4" : undefined} points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
            {s.values.map((v, i) => (
              <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 4} className="dot" />
            ))}
            <text className="end-label" x={x(n - 1) + 8} y={y(s.values[n - 1]) + 4}>
              {s.label}
            </text>
          </g>
        ))}
      </svg>
      {hover !== null && (
        <div className="tooltip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <strong>{formatShort(dates[hover])}</strong>
          {series.map((s) => (
            <span key={s.key}>
              <i className={`key ${s.cls}`} /> {s.label}: {fmt(s.values[hover])}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Pylväskaavio viikkovolyymille. */
function BarChart({ weeks, values }: { weeks: string[]; values: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const { max } = niceScale(Math.max(...values));
  const n = weeks.length;
  const plotW = W - PAD.l - 16;
  const bw = plotW / n;
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Volyymi viikoittain" onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((f) => (
          <g key={f} className="grid">
            <line x1={PAD.l} x2={W - 16} y1={y(f * max)} y2={y(f * max)} />
            <text x={PAD.l - 6} y={y(f * max) + 4} textAnchor="end">
              {fmtVolume(f * max)}
            </text>
          </g>
        ))}
        {values.map((v, i) => {
          const h = H - PAD.b - y(v);
          const bx = PAD.l + i * bw + 1;
          return (
            <g key={weeks[i]} onMouseEnter={() => setHover(i)}>
              <rect className="hit" x={PAD.l + i * bw} y={PAD.t} width={bw} height={H - PAD.t - PAD.b} />
              {v > 0 && (
                <path
                  className={hover === i ? "bar s1 hover" : "bar s1"}
                  d={`M${bx},${H - PAD.b} v${-(h - 4)} q0,-4 4,-4 h${bw - 10} q4,0 4,4 v${h - 4} z`}
                />
              )}
            </g>
          );
        })}
        {[0, n - 1].map((i) => (
          <text key={i} className="axis-label" x={PAD.l + i * bw + bw / 2} y={H - 8} textAnchor="middle">
            vk {formatShort(weeks[i])}
          </text>
        ))}
      </svg>
      {hover !== null && (
        <div className="tooltip" style={{ left: `${((PAD.l + hover * bw + bw / 2) / W) * 100}%` }}>
          <strong>Viikko {formatShort(weeks[hover])}</strong>
          <span>{fmtVolume(values[hover])}</span>
        </div>
      )}
    </div>
  );
}

export default function ProgressView({ version, level }: { version: number; level: string | null }) {
  const { data: rows, error } = useAsync(allSets, version);
  const [slug, setSlug] = useState<string | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const range = useMemo(() => targetRange(level), [level]);
  const muscleSets = useMemo(() => weeklyRegionSets(rows ?? [], addDays(todayIso(), weekOffset * 7)), [rows, weekOffset]);

  const records = useMemo(() => [...personalRecords(rows ?? []).values()].sort((a, b) => b.best1RM - a.best1RM || b.maxReps - a.maxReps), [rows]);
  const current = slug ?? records[0]?.slug ?? null;
  const series = useMemo(() => (rows && current ? exerciseSeries(rows, current) : []), [rows, current]);
  const weeks = useMemo(() => {
    const vol = weeklyVolume(rows ?? []);
    const end = weekStart(todayIso());
    const list = Array.from({ length: 12 }, (_, i) => addDays(end, (i - 11) * 7));
    return { list, values: list.map((w) => vol.get(w) ?? 0) };
  }, [rows]);

  if (error) return <p className="error">{error}</p>;
  if (!rows) return <p className="muted">Ladataan…</p>;

  const weighted = current ? isWeighted(current) : false;
  const shownWeek = weekStart(addDays(todayIso(), weekOffset * 7));
  const muscles = (
    <section className="panel">
      <header className="row">
        <h3>Lihaskartta</h3>
        <div className="segmented" role="group" aria-label="Viikko">
          <button className={weekOffset === -1 ? "active" : ""} onClick={() => setWeekOffset(-1)}>
            Viime viikko
          </button>
          <button className={weekOffset === 0 ? "active" : ""} onClick={() => setWeekOffset(0)}>
            Tämä viikko
          </button>
        </div>
        <span className="muted small">
          {formatShort(shownWeek)}–{formatShort(addDays(shownWeek, 6))}
        </span>
      </header>
      <MuscleMap sets={muscleSets} range={range} />
    </section>
  );

  if (rows.length === 0)
    return (
      <div className="progress">
        <p className="muted">Edistyminen näkyy täällä, kun olet kirjannut ensimmäiset treenit.</p>
        {muscles}
        <GoalsPanel rows={rows} />
      </div>
    );

  return (
    <div className="progress">
      {muscles}
      <GoalsPanel rows={rows} />
      <section className="panel">
        <header className="row">
          <h3>Kehitys liikkeittäin</h3>
          <select value={current ?? ""} onChange={(e) => setSlug(e.target.value)} aria-label="Valitse liike">
            {records.map((r) => (
              <option key={r.slug} value={r.slug}>
                {exerciseName(r.slug)}
              </option>
            ))}
          </select>
        </header>
        {current && series.length > 0 && (
          <LineChart
            dates={series.map((p) => p.date)}
            unit={weighted ? "kg" : unitLabel(current)}
            series={
              weighted
                ? [
                    { key: "w", label: "Paras paino", cls: "s1", values: series.map((p) => p.bestWeight) },
                    { key: "e", label: "Arvioitu 1RM", cls: "s2", dashed: true, values: series.map((p) => Math.round(p.best1RM * 10) / 10) },
                  ]
                : [{ key: "r", label: isTimed(current) ? "Pisin aika" : "Eniten toistoja", cls: "s1", values: series.map((p) => p.maxReps) }]
            }
          />
        )}
        <p className="muted small">Arvioitu 1RM lasketaan Epleyn kaavalla: paino × (1 + toistot / 30).</p>
      </section>

      <section className="panel">
        <h3>Volyymi viikoittain (kg × toistot), 12 viikkoa</h3>
        <BarChart weeks={weeks.list} values={weeks.values} />
      </section>

      <section className="panel">
        <h3>Henkilökohtaiset ennätykset</h3>
        <table className="plan">
          <thead>
            <tr>
              <th>Liike</th>
              <th>Paras paino</th>
              <th>Arvioitu 1RM</th>
              <th>Eniten toistoja / s</th>
              <th>Päivä</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.slug}>
                <td>
                  <button className="link" onClick={() => setSlug(r.slug)}>
                    {exerciseName(r.slug)}
                  </button>
                </td>
                <td>{r.bestWeight ? fmtKg(r.bestWeight) : "–"}</td>
                <td>{r.best1RM ? fmtKg(r.best1RM) : "–"}</td>
                <td>
                  {r.maxReps} {isTimed(r.slug) ? "s" : ""}
                </td>
                <td>{formatShort(r.date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
