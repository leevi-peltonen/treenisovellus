import { useCallback, useEffect, useState } from "react";
import { AVOID_LABEL, askReadiness, listAvoided, setAskReadiness, setAvoided, type AvoidedExercise } from "../../training/prefs";
import { exerciseName } from "../training/shared";

/** Mieltymykset: vältettävät liikkeet (#46) ja vireen kysyminen ennen treeniä (#47). */
export default function PreferenceSettings() {
  const [avoided, setList] = useState<AvoidedExercise[]>([]);
  const [ask, setAsk] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    Promise.all([listAvoided(), askReadiness()])
      .then(([list, a]) => {
        setList(list);
        setAsk(a);
      })
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);
  useEffect(reload, [reload]);

  const run = (p: Promise<unknown>) => p.then(reload).catch((e) => setError(String(e?.message ?? e)));

  return (
    <section className="settings-section">
      <h3>Mieltymykset</h3>
      <label className="check-row">
        <input type="checkbox" checked={ask} onChange={(e) => run(setAskReadiness(e.target.checked))} /> Kysy unta ja energiaa ennen treeniä
      </label>
      <h4>Vältettävät liikkeet</h4>
      <p className="muted">
        Nämä liikkeet jäävät pois uusista ohjelmista ja jaksoista; tilalle valitaan saman liikemallin seuraava liike. Merkitse liike treenin
        aikana (Vaihda tänään), ohjelmassa tai Liikkeet-välilehdellä.
      </p>
      {avoided.length === 0 ? (
        <p className="muted">Ei merkittyjä liikkeitä.</p>
      ) : (
        <ul className="avoid-list">
          {avoided.map((a) => (
            <li key={a.slug}>
              <span>
                {exerciseName(a.slug)} <span className="tag">{AVOID_LABEL[a.kind]}</span>
              </span>
              <button className="btn" onClick={() => run(setAvoided(a.slug, null))}>
                Poista merkintä
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
