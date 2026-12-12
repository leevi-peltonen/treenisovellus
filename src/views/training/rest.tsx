import { useEffect, useRef, useState } from "react";
import { fmtClock } from "../../training/format";
import { REST_OVER, REST_WARNING, say } from "../../voice";

/** Piippaus: `count` lyhyttä ääntä. */
export function beep(count = 3, freq = 880) {
  try {
    const ctx = new AudioContext();
    Array.from({ length: count }, (_, i) => i * 0.25).forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
    setTimeout(() => ctx.close(), 400 + count * 250);
  } catch {
    /* ääni ei ole käytettävissä */
  }
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Lepoajan tila: päättymishetki (ms) ja kokonaiskesto (s). */
export interface RestState {
  endsAt: number | null;
  total: number;
}

const REST_KEY = "treeni.restEndsAt";

/** Lepoajastimen tila, joka säilyy localStoragessa, vaikka näkymä vaihtuu. */
export function useRestState(): [RestState, (endsAt: number | null, total: number) => void] {
  const [rest, setRest] = useState<RestState>(() => {
    const saved = Number(localStorage.getItem(REST_KEY));
    return { endsAt: saved > Date.now() - 60_000 ? saved : null, total: 90 };
  });
  const set = (endsAt: number | null, total: number) => {
    setRest({ endsAt, total });
    if (endsAt) localStorage.setItem(REST_KEY, String(endsAt));
    else localStorage.removeItem(REST_KEY);
  };
  return [rest, set];
}

/**
 * Lepoajastin: piippaa kerran 10 s ennen loppua ja kolmesti lopussa (#43). Ääniohjaus (#88)
 * sanoo 5 s ennen loppua "valmistaudu" ja lopussa seuraavan sarjan (`nextCue`).
 * `big` näyttää ajastimen isona treenitilassa.
 */
export function RestTimer({
  rest,
  onChange,
  big = false,
  nextCue,
}: {
  rest: RestState;
  onChange: (endsAt: number | null, total: number) => void;
  big?: boolean;
  nextCue?: string;
}) {
  const now = useNow(250);
  const warned = useRef<number | null>(null);
  const spoken = useRef<number | null>(null);
  const beeped = useRef<number | null>(null);
  const { endsAt, total } = rest;
  const left = endsAt ? Math.ceil((endsAt - now) / 1000) : 0;
  useEffect(() => {
    if (!endsAt) return;
    if (left <= 10 && left > 0 && total > 15 && warned.current !== endsAt) {
      warned.current = endsAt;
      beep(1, 660);
    }
    if (left <= 5 && left > 0 && total > 15 && spoken.current !== endsAt) {
      spoken.current = endsAt;
      say(REST_WARNING, true);
    }
    if (left <= 0 && beeped.current !== endsAt) {
      beeped.current = endsAt;
      beep();
      say(`${REST_OVER} ${nextCue ?? ""}`.trim(), true);
    }
  }, [endsAt, left, total, nextCue]);
  if (!endsAt) return null;
  const over = left <= 0;
  return (
    <div className={`rest-timer${over ? " over" : ""}${big ? " big" : ""}`} role="timer">
      <div className="rest-bar" style={{ width: `${over ? 100 : Math.max(0, 100 - (left / total) * 100)}%` }} />
      <span className="rest-label">{over ? "Lepo ohi, seuraava sarja!" : "Lepo"}</span>
      <span className="rest-clock">{over ? fmtClock(-left) : fmtClock(left)}</span>
      {!over && (
        <>
          <button className="btn" onClick={() => onChange(endsAt - 15_000, total)}>
            −15 s
          </button>
          <button className="btn" onClick={() => onChange(endsAt + 15_000, total + 15)}>
            +15 s
          </button>
        </>
      )}
      <button className="btn" onClick={() => onChange(null, total)}>
        {over ? "Sulje" : "Ohita"}
      </button>
    </div>
  );
}
