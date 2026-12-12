import { useCallback, useMemo, useState } from "react";
import { CIRCUIT_MINUTES, circuitSeconds, dailyVariation, generateCircuit, LEVEL_INFO, type Circuit, type StationRole } from "../../circuit/generator";
import { GET_READY_SECONDS } from "../../circuit/session";
import type { CircuitSuggestion } from "../../circuit/suggest";
import { LEVELS, type Level } from "../../training/generator";
import { getInventory } from "../../training/repo";
import { listAvoided } from "../../training/prefs";
import { exerciseBySlug } from "../../training/meta";
import { todayIso } from "../../training/dates";
import { useAsync } from "../training/shared";
import CircuitSession from "./CircuitSession";
import { useCircuitSessions } from "./hooks";
import "./circuit.css";

const ROLE_LABEL: Record<StationRole, string> = {
  syke: "syke",
  jalat: "jalat",
  tyonto: "työntö",
  veto: "veto",
  keskivartalo: "keskivartalo",
};

const MINUTES_KEY = "treeni.circuitMinutes";

/** Piirin yhteenveto, esim. "5 liikettä × 3 kierrosta · 40 s työ / 20 s lepo · noin 15 min". */
export function circuitSummary(c: Circuit): string {
  const min = Math.round((circuitSeconds(c) + GET_READY_SECONDS) / 60);
  return `${c.stations.length} liikettä × ${c.rounds} ${c.rounds === 1 ? "kierros" : "kierrosta"} · ${c.work} s työ / ${c.rest} s lepo · noin ${min} min`;
}

/**
 * Kuntopiirikortti (#90): sovellus tekee piirin omista välineistä, kesto ja taso valitaan
 * napeilla. Ehdotuksena (lepopäivä, viikon treenejä jäänyt väliin) kortti korostuu.
 */
export default function CircuitCard({ level: programLevel, suggestion }: { level: Level | null; suggestion: CircuitSuggestion | null }) {
  const today = todayIso();
  const inventory = useAsync(getInventory);
  const avoided = useAsync(listAvoided);
  const { sessions } = useCircuitSessions();
  const [minutes, setMinutes] = useState(() => Number(localStorage.getItem(MINUTES_KEY)) || 15);
  const [level, setLevel] = useState<Level>(programLevel ?? "aloittelija");
  const [shuffle, setShuffle] = useState(0);
  const [opened, setOpened] = useState(false);
  const [running, setRunning] = useState<Circuit | null>(null);

  const circuit = useMemo(
    () =>
      inventory.data
        ? generateCircuit({
            minutes,
            level,
            equipment: inventory.data.items,
            avoid: (avoided.data ?? []).map((a) => a.slug),
            variation: dailyVariation(today) + shuffle,
          })
        : null,
    [inventory.data, avoided.data, minutes, level, today, shuffle],
  );
  const pickMinutes = useCallback((m: number) => {
    setMinutes(m);
    localStorage.setItem(MINUTES_KEY, String(m));
  }, []);

  // Ehdotettu piiri näytetään heti auki.
  const open = opened || !!suggestion;
  const doneToday = sessions.filter((s) => s.date === today);

  return (
    <section className={suggestion ? "circuit-card suggested" : "circuit-card"}>
      <header className="circuit-head">
        <h3>Kuntopiiri</h3>
        {doneToday.length > 0 && <span className="done-note">✓ Tehty tänään ({Math.max(1, Math.round(doneToday[0].durationSec / 60))} min)</span>}
        {!open && (
          <button className="btn" onClick={() => setOpened(true)}>
            Tee kuntopiiri
          </button>
        )}
      </header>
      {suggestion && <p className="muted small">{suggestion.reason}</p>}
      {!suggestion && !open && <p className="muted small">Lyhyt intervallipiiri omilla välineillä, esim. lepopäivälle. Ei vaikuta voimaliikkeiden painoihin.</p>}
      {open && circuit && (
        <>
          <div className="row circuit-options">
            <div className="segmented" role="group" aria-label="Kesto">
              {CIRCUIT_MINUTES.map((m) => (
                <button key={m} className={m === minutes ? "active" : ""} onClick={() => pickMinutes(m)}>
                  {m} min
                </button>
              ))}
            </div>
            <div className="segmented" role="group" aria-label="Taso">
              {LEVELS.map((l) => (
                <button key={l} className={l === level ? "active" : ""} onClick={() => setLevel(l)}>
                  {LEVEL_INFO[l].label}
                </button>
              ))}
            </div>
            <button className="link small" onClick={() => setShuffle((n) => n + 1)}>
              Vaihda liikkeet
            </button>
          </div>
          <ol className="circuit-stations">
            {circuit.stations.map((s) => (
              <li key={s.slug}>
                <span>{exerciseBySlug(s.slug)?.name ?? s.slug}</span>
                <span className="muted small">{ROLE_LABEL[s.role]}</span>
              </li>
            ))}
          </ol>
          <div className="row">
            <button className="btn primary" onClick={() => setRunning(circuit)} disabled={circuit.stations.length === 0}>
              ▶ Aloita kuntopiiri
            </button>
            <span className="muted small">{circuitSummary(circuit)}</span>
          </div>
        </>
      )}
      {running && <CircuitSession circuit={running} kettlebellKg={inventory.data?.kettlebells[0] ?? null} onClose={() => setRunning(null)} />}
    </section>
  );
}
