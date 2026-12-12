import { useCallback, useEffect, useState } from "react";
import { AVOID_LABEL, askReadiness, listAvoided, setAskReadiness, setAvoided, type AvoidedExercise } from "../../training/prefs";
import { exerciseName } from "../training/shared";
import { getPostureMode, setPostureMode, type PostureMode } from "../../training/posture";

const POSTURE_OPTIONS: { mode: PostureMode; label: string }[] = [
  { mode: "auto", label: "Liikkuvuustestin mukaan" },
  { mode: "on", label: "Aina" },
  { mode: "off", label: "Ei" },
];

/** Mieltymykset: vältettävät liikkeet (#46), vireen kysyminen ennen treeniä (#47) ja ryhtiosio (#87). */
export default function PreferenceSettings() {
  const [avoided, setList] = useState<AvoidedExercise[]>([]);
  const [ask, setAsk] = useState(true);
  const [posture, setPosture] = useState<PostureMode>("auto");
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    Promise.all([listAvoided(), askReadiness(), getPostureMode()])
      .then(([list, a, p]) => {
        setList(list);
        setAsk(a);
        setPosture(p);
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
      <h4>Ryhtiosio</h4>
      <p className="muted">
        Jokaisen treenin loppuun tulee kaksi lantion asentoa ja istumatyötä tukevaa liikettä (keskivartalo ja pakarat). Ohjelma ei muutu, ja
        aikabudjetissa ryhtiosio karsitaan vasta muiden apuliikkeiden jälkeen. Automaattisesti osio on päällä, jos liikkuvuustesti viittaa
        lantion etukallistukseen.
      </p>
      <div className="segmented" role="group" aria-label="Ryhtiosio">
        {POSTURE_OPTIONS.map((o) => (
          <button key={o.mode} className={posture === o.mode ? "active" : ""} onClick={() => run(setPostureMode(o.mode))}>
            {o.label}
          </button>
        ))}
      </div>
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
