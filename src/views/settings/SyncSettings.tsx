import { useEffect, useState } from "react";
import { renderSVG } from "uqr";
import { isTauri } from "../../db";
import { disableSync, enableSync, loadSyncConfig, onSyncStatus, replaceToken, syncNow, type SyncStatus } from "../../sync/desktop";
import { pairingUrl, type SyncConfig } from "../../sync/engine";
import { TOKEN_URL } from "../../sync/gist";

/** Yhdistämis-QR piilotetaan hetken päästä, koska siinä on token ja salausavain. */
const PAIR_VISIBLE_MS = 60_000;

async function openTokenPage() {
  if (isTauri()) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(TOKEN_URL);
  } else window.open(TOKEN_URL, "_blank", "noopener");
}

function fmtTime(iso: string | null): string {
  if (!iso) return "ei vielä";
  return new Date(iso).toLocaleString("fi-FI", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Asetukset → Puhelin ja pilvi (#127): pilvisynkan käyttöönotto ja puhelimen yhdistäminen. */
export default function SyncSettings() {
  const [config, setConfig] = useState<SyncConfig | null | undefined>(undefined);
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pairing, setPairing] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);

  useEffect(() => {
    loadSyncConfig()
      .then(setConfig)
      .catch(() => setConfig(null));
    return onSyncStatus(setStatus);
  }, []);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const enable = () =>
    run(async () => {
      const c = await enableSync(token);
      setConfig(c);
      setToken("");
      setPairing(true);
    });

  const updateToken = () =>
    run(async () => {
      await replaceToken(token);
      setConfig(await loadSyncConfig());
      setToken("");
      setMessage("Token vaihdettu. Yhdistä puhelin uudelleen, jotta sekin käyttää uutta tokenia.");
    });

  const tokenField = (
    <label className="sync-token">
      Token
      <input type="password" autoComplete="off" spellCheck={false} placeholder="github_pat_…" value={token} onChange={(e) => setToken(e.target.value)} />
    </label>
  );

  return (
    <section className="settings-section">
      <h3>Puhelin ja pilvi</h3>
      <p className="muted">
        Pilvisynkka pitää kotivaraston, opitut viivakoodit ja viikon ostoslistan samana koneella ja puhelimessa. Data on salattuna omassa salaisessa
        GitHub-gistissäsi, ja avain on vain laitteillasi. Ilman synkkaa ostoslistan voi edelleen viedä puhelimeen QR-koodilla.
      </p>

      {config === undefined ? (
        <p className="muted">Ladataan…</p>
      ) : !config ? (
        <>
          <ol className="sync-steps">
            <li>
              Luo GitHubissa token, jolla on vain Gists-oikeus. Lomake avautuu valmiiksi täytettynä: paina sivun alalaidasta <strong>Generate token</strong>.
              <div className="row">
                <button className="btn" onClick={() => void openTokenPage()}>
                  Luo token GitHubissa
                </button>
              </div>
            </li>
            <li>
              Kopioi token tähän ja ota synkka käyttöön.
              <div className="row">
                {tokenField}
                <button className="btn primary" disabled={busy || token.trim().length < 20} onClick={enable}>
                  {busy ? "Otetaan käyttöön…" : "Ota käyttöön"}
                </button>
              </div>
            </li>
            <li>Yhdistä puhelin skannaamalla QR-koodi, joka tulee näkyviin.</li>
          </ol>
        </>
      ) : (
        <>
          <dl className="kv">
            <dt>Tila</dt>
            <dd>{status?.syncing ? "Synkataan…" : status?.error ? <span className="error">{status.error}</span> : "Käytössä"}</dd>
            <dt>Viimeksi synkattu</dt>
            <dd>{fmtTime(status?.lastAt ?? null)}</dd>
          </dl>
          <div className="row">
            <button className="btn primary" onClick={() => setPairing(true)}>
              Yhdistä puhelin
            </button>
            <button className="btn" disabled={busy || status?.syncing} onClick={() => run(syncNow)}>
              Synkkaa nyt
            </button>
            <button className="btn" onClick={() => setConfirmOff(true)}>
              Poista käytöstä
            </button>
          </div>
          {status?.errorKind === "token" && (
            <>
              <p className="hint-text">Luo uusi token ja liitä se tähän. Gist ja avain pysyvät samoina.</p>
              <div className="row">
                <button className="btn" onClick={() => void openTokenPage()}>
                  Luo token GitHubissa
                </button>
                {tokenField}
                <button className="btn primary" disabled={busy || token.trim().length < 20} onClick={updateToken}>
                  Vaihda token
                </button>
              </div>
            </>
          )}
          {confirmOff && (
            <div className="banner warn">
              <span>
                Poistetaanko pilvisynkka käytöstä tällä koneella? Koneen varasto säilyy, mutta muutokset eivät enää kulje puhelimeen. Peru token tarvittaessa
                GitHubin asetuksista.
              </span>
              <div className="row">
                <button
                  className="btn primary"
                  onClick={() =>
                    run(async () => {
                      await disableSync();
                      setConfig(null);
                      setConfirmOff(false);
                    })
                  }
                >
                  Poista käytöstä
                </button>
                <button className="btn" onClick={() => setConfirmOff(false)}>
                  Peruuta
                </button>
              </div>
            </div>
          )}
          <p className="hint-text">Synkka tapahtuu itsestään, kun sovellus käynnistyy tai saa fokuksen, viiden minuutin välein ja pian muutosten jälkeen.</p>
        </>
      )}
      {message && <p className="hint-text">{message}</p>}
      {pairing && config && <PairingDialog config={config} onClose={() => setPairing(false)} />}
    </section>
  );
}

/** Yhdistämis-QR puhelimelle: gistin tunniste, token ja avain linkin #-osassa. */
function PairingDialog({ config, onClose }: { config: SyncConfig; onClose: () => void }) {
  const [svg] = useState(() => renderSVG(pairingUrl(config), { ecc: "L", border: 2, pixelSize: 6, blackColor: "#000", whiteColor: "#fff" }));
  useEffect(() => {
    const t = window.setTimeout(onClose, PAIR_VISIBLE_MS);
    return () => window.clearTimeout(t);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal phone-share" onClick={(ev) => ev.stopPropagation()} role="dialog" aria-label="Yhdistä puhelin">
        <div className="modal-head">
          <div>
            <h2>Yhdistä puhelin</h2>
            <p className="muted">Koodi piilotetaan minuutin kuluttua.</p>
          </div>
          <button className="btn" onClick={onClose}>
            Sulje
          </button>
        </div>
        <div className="phone-share-body">
          <div className="qr" aria-label="QR-koodi">
            <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt="Yhdistämisen QR-koodi" />
          </div>
          <ol className="phone-share-steps">
            <li>
              Avaa <strong>Ostoslista</strong>-sovellus iPhonen Koti-valikosta ja paina <strong>Skannaa</strong>.
            </li>
            <li>Osoita kameralla tätä koodia. Puhelin yhdistyy pilveen ja hakee varaston ja viikon ostoslistan.</li>
            <li>Koodissa on pilven avain: älä näytä sitä muille äläkä ota siitä kuvakaappausta.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
