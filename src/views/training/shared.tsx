import { useEffect, useState, type ReactNode } from "react";
import ExerciseViewer from "../../components/ExerciseViewer";
import { ANIMATIONS } from "../../anim/animations";
import { exerciseBySlug, unitLabel } from "../../training/meta";
import { fmtKg, fmtRange, fmtRest, fmtSets } from "../../training/format";
import type { PlanItem } from "../../training/session";
import type { Advice } from "../../training/progression";

export const exerciseName = (slug: string) => exerciseBySlug(slug)?.name ?? slug;

/** Painike, joka kysyy vahvistuksen ennen toimintoa. */
export function ConfirmButton({
  children,
  question = "Oletko varma?",
  onConfirm,
  className = "btn danger",
}: {
  children: ReactNode;
  question?: string;
  onConfirm: () => void;
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className={className} onClick={() => setAsking(true)}>
        {children}
      </button>
    );
  return (
    <span className="confirm">
      <span>{question}</span>
      <button
        className="btn danger"
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        Kyllä
      </button>
      <button className="btn" onClick={() => setAsking(false)}>
        Peru
      </button>
    </span>
  );
}

/** Liikkeen ohje ja 3D-animaatio ponnahdusikkunassa. */
export function ExerciseInfoModal({ slug, onClose }: { slug: string; onClose: () => void }) {
  const e = exerciseBySlug(slug);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!e) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(ev) => ev.stopPropagation()} role="dialog" aria-label={e.name}>
        <header className="modal-head">
          <div>
            <h2>{e.name}</h2>
            <p className="muted">
              {e.muscles} · {e.equipment}
            </p>
          </div>
          <button className="btn" onClick={onClose} aria-label="Sulje">
            ✕
          </button>
        </header>
        <ExerciseViewer animation={ANIMATIONS[e.animation]} />
        <div className="instructions">
          <div>
            <h3>Suoritus</h3>
            <ol>
              {e.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
          <div>
            <h3>Vinkit</h3>
            <ul>
              {e.tips.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Liikkeen nimi, joka avaa ohjeen. */
export function ExerciseLink({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="link" onClick={() => setOpen(true)} title="Näytä ohje ja animaatio">
        {exerciseName(slug)}
      </button>
      {open && <ExerciseInfoModal slug={slug} onClose={() => setOpen(false)} />}
    </>
  );
}

const ADVICE: Record<Advice, { icon: string; label: string; cls: string }> = {
  aloitus: { icon: "★", label: "Ensimmäinen kerta", cls: "advice start" },
  nosta: { icon: "↑", label: "Nosta", cls: "advice up" },
  pida: { icon: "→", label: "Sama paino", cls: "advice keep" },
  kevenna: { icon: "↓", label: "Kevennä", cls: "advice down" },
  "lisaa-toistoja": { icon: "↑", label: "Lisää toistoja", cls: "advice up" },
  kevennys: { icon: "↓", label: "Kevennysviikko", cls: "advice down" },
};

export function AdviceBadge({ advice, note }: { advice: Advice; note?: string }) {
  const a = ADVICE[advice];
  return (
    <span className={a.cls} title={note}>
      {a.icon} {a.label}
    </span>
  );
}

/** Lämmittelysarjat lyhyesti, esim. "Lämmittely: 6 kg × 8, 10 kg × 5". */
export const warmupText = (sets: { reps: number | null; weightKg: number | null }[]) =>
  sets.length ? `Lämmittely: ${sets.map((s) => `${fmtKg(s.weightKg)} × ${s.reps ?? "–"}`).join(", ")}` : "";

const suggestionText = (p: PlanItem) => {
  const first = p.suggested[0];
  if (!first) return "–";
  if (first.weightKg) return fmtKg(first.weightKg);
  return `${first.reps} ${unitLabel(p.slug)}`;
};

/** Päivän liikkeet ehdotuksineen (Tänään- ja kalenterinäkymä). */
/** Merkki ryhtiosion liikkeelle (#87). */
export function PostureTag() {
  return (
    <span className="tag planned" title="Ryhtiosio: sovellus lisää tämän treenin loppuun lantion asennon ja istumatyön tueksi. Asetukset → Mieltymykset.">
      Ryhti
    </span>
  );
}

export function DayPlanList({ plan, compact = false }: { plan: PlanItem[]; compact?: boolean }) {
  if (plan.length === 0) return <p className="muted">Päivässä ei ole liikkeitä.</p>;
  if (compact)
    return (
      <ul className="plan-compact">
        {plan.map((p, i) => (
          <li key={`${p.slug}-${i}`}>
            <div className="line">
              <span>
                <ExerciseLink slug={p.slug} /> {p.posture && <PostureTag />}
              </span>
              <span>
                <strong>{suggestionText(p)}</strong> <AdviceBadge advice={p.advice} note={p.note} />
              </span>
            </div>
            <div className="sub">
              {p.sets} × {fmtRange(p.slug, p.repsMin, p.repsMax)} · lepo {fmtRest(p.restSec)}
              {p.previous ? ` · viimeksi ${fmtSets(p.slug, p.previous)}` : ""}
            </div>
            {(p.setup || p.warmups.length > 0 || p.tempo) && (
              <div className="sub setup">{[p.tempo && `Tempo ${p.tempo}`, p.setup, warmupText(p.warmups)].filter(Boolean).join(" · ")}</div>
            )}
          </li>
        ))}
      </ul>
    );
  return (
    <table className="plan">
      <thead>
        <tr>
          <th>Liike</th>
          <th>Tavoite</th>
          <th>Ehdotus</th>
          <th>Viimeksi</th>
        </tr>
      </thead>
      <tbody>
        {plan.map((p, i) => (
          <tr key={`${p.slug}-${i}`}>
            <td>
              <ExerciseLink slug={p.slug} /> {p.posture && <PostureTag />}
              <div className="sub">Lepo {fmtRest(p.restSec)}</div>
            </td>
            <td>
              {p.sets} × {fmtRange(p.slug, p.repsMin, p.repsMax)}
            </td>
            <td>
              <strong>{suggestionText(p)}</strong>{" "}
              <AdviceBadge advice={p.advice} note={p.note} />
              <div className="sub">{p.note}</div>
              {p.tempo && <div className="sub setup">Tempo {p.tempo}</div>}
              {p.setup && <div className="sub setup">{p.setup}</div>}
              {p.warmups.length > 0 && <div className="sub setup">{warmupText(p.warmups)}</div>}
            </td>
            <td className="sub">{p.previous ? fmtSets(p.slug, p.previous) : "–"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Pieni apuri asynkroniselle lataukselle. Lataus tehdään uudelleen aina, kun `fn` vaihtuu,
 * joten anna se `useCallback`-funktiona oikeilla riippuvuuksilla. `reloadKey` pakottaa
 * uudelleenlatauksen, kun tieto on muuttunut tietokannassa (esim. uusi treeni kirjattu).
 */
export function useAsync<T>(fn: () => Promise<T>, reloadKey?: unknown): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    let alive = true;
    fn()
      .then((data) => alive && setState({ data, error: null }))
      .catch((e) => alive && setState({ data: null, error: String(e?.message ?? e) }));
    return () => {
      alive = false;
    };
  }, [fn, reloadKey]);
  return state;
}

const parseNum = (v: string): number | null => {
  const n = Number(v.replace(",", ".").trim());
  return v.trim() === "" || Number.isNaN(n) ? null : n;
};
const showNum = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

/**
 * Numerokenttä, joka hyväksyy desimaalipilkun. `onCommit` kutsutaan joka muutoksella
 * (live) tai vasta kentästä poistuttaessa (`commitOnBlur`).
 */
export function NumInput({
  value,
  onCommit,
  commitOnBlur = false,
  label,
  className = "num",
}: {
  value: number | null;
  onCommit: (n: number | null) => void;
  commitOnBlur?: boolean;
  label: string;
  className?: string;
}) {
  const [text, setText] = useState(showNum(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(showNum(value));
  }, [value, focused]);
  return (
    <input
      className={className}
      inputMode="decimal"
      aria-label={label}
      value={text}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => {
        setText(e.target.value);
        if (!commitOnBlur) onCommit(parseNum(e.target.value));
      }}
      onBlur={() => {
        setFocused(false);
        const n = parseNum(text);
        if (commitOnBlur && n !== value) onCommit(n);
      }}
    />
  );
}
