import { useMemo, useState, type ReactNode } from "react";
import ExerciseViewer from "../../components/ExerciseViewer";
import { STRETCH_ANIMATIONS } from "../../anim/stretchAnimations";
import { STRETCHES, STRETCH_AREAS, areasOf, formatDose, type StretchArea } from "../../data/stretches";
import { singleRoutine } from "../../stretching/session";
import type { Routine } from "../../stretching/generator";
import StretchSession from "./StretchSession";
import "./stretching.css";

const PLACE_LABEL = { lattia: "Lattialla", tuoli: "Tuolilla", seisten: "Seisten" } as const;
const TYPE_LABEL = { staattinen: "Staattinen venytys", dynaaminen: "Liikkuvuusliike", aktivointi: "Aktivointi" } as const;

/** Venytysten lista ja tietonäkymä Liikkeet-välilehdellä. */
export default function StretchBrowser({ switcher }: { switcher: ReactNode }) {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState<StretchArea | null>(null);
  const [selected, setSelected] = useState(STRETCHES[0].slug);
  const [side, setSide] = useState<"vasen" | "oikea">("vasen");
  const [trying, setTrying] = useState<Routine | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return STRETCHES.filter(
      (s) => (!area || areasOf(s).includes(area)) && (!q || s.name.toLowerCase().includes(q) || s.muscles.toLowerCase().includes(q)),
    );
  }, [query, area]);
  // Ryhmittely pääalueen mukaan; suodatettaessa venytys näkyy valitun alueen alla.
  const groups = STRETCH_AREAS.map((a) => ({ area: a, items: filtered.filter((s) => (area ? a === area : s.area === a)) })).filter((g) => g.items.length);
  const stretch = STRETCHES.find((s) => s.slug === selected) ?? STRETCHES[0];
  const twoSided = stretch.sides === "molemmat";
  const holdSeconds = "seconds" in stretch.dose ? Math.min(stretch.dose.seconds, 8) : undefined;

  return (
    <div className="exercises">
      <aside className="exercise-list">
        {switcher}
        <input type="search" placeholder="Hae venytystä tai lihasta…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="chips">
          <button className={area === null ? "chip active" : "chip"} onClick={() => setArea(null)}>
            Kaikki
          </button>
          {STRETCH_AREAS.map((a) => (
            <button key={a} className={area === a ? "chip active" : "chip"} onClick={() => setArea(a)}>
              {a}
            </button>
          ))}
        </div>
        <ul>
          {groups.flatMap((g) => [
            <li key={`alue-${g.area}`} className="group-heading">
              {g.area}
            </li>,
            ...g.items.map((s) => (
              <li key={s.slug}>
                <button
                  className={s.slug === stretch.slug ? "item active" : "item"}
                  onClick={() => {
                    setSelected(s.slug);
                    setSide("vasen");
                  }}
                >
                  <span className="item-name">{s.name}</span>
                  <span className="item-meta">
                    {PLACE_LABEL[s.place]} · {formatDose(s, s.dose)}
                  </span>
                </button>
              </li>
            )),
          ])}
          {filtered.length === 0 && <li className="muted empty">Ei hakutuloksia.</li>}
        </ul>
      </aside>

      <section className="exercise-detail">
        <header>
          <h2>{stretch.name}</h2>
          <p className="muted">
            {TYPE_LABEL[stretch.type]} · {areasOf(stretch).join(", ")}
          </p>
        </header>
        <div className="stretch-facts">
          <span>
            <strong>Lihakset:</strong> {stretch.muscles}
          </span>
          <span>
            <strong>Paikka:</strong> {PLACE_LABEL[stretch.place]}
          </span>
          <span>
            <strong>Välineet:</strong> {stretch.equipment.length ? stretch.equipment.join(", ") : "Ei välineitä"}
          </span>
          <span>
            <strong>{"seconds" in stretch.dose ? "Pito" : "Toistot"}:</strong> {formatDose(stretch, stretch.dose)}
          </span>
        </div>
        <ExerciseViewer animation={STRETCH_ANIMATIONS[stretch.animation]} mirror={twoSided && side === "oikea"} holdSeconds={holdSeconds} />
        <div className="row" style={{ marginTop: "0.6rem" }}>
          {twoSided && (
            <div className="segmented" role="group" aria-label="Puoli">
              <button className={side === "vasen" ? "active" : ""} onClick={() => setSide("vasen")}>
                Vasen
              </button>
              <button className={side === "oikea" ? "active" : ""} onClick={() => setSide("oikea")}>
                Oikea
              </button>
            </div>
          )}
          <button className="btn primary" onClick={() => setTrying(singleRoutine(stretch.slug))}>
            ▶ Kokeile ajastimen kanssa
          </button>
        </div>
        <div className="instructions">
          <div>
            <h3>Suoritus</h3>
            <ol>
              {stretch.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
          <div>
            <h3>Vinkit</h3>
            <ul>
              {stretch.tips.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            {stretch.warnings.length > 0 && (
              <div className="warnings">
                <strong>Huomioi</strong>
                <ul>
                  {stretch.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="legend">
              <span className="swatch" /> Korostettu = venyvä tai aktivoituva alue
            </p>
          </div>
        </div>
      </section>
      {trying && <StretchSession routine={trying} onClose={() => setTrying(null)} />}
    </div>
  );
}
