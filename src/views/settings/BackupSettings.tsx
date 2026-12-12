import { useCallback, useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { isTauri } from "../../db";
import { AUTO_KEEP, REASON_LABEL, backupInfo, backupNow, exportBackup, reasonOf, restoreBackup, setBackupDir, type BackupInfo } from "../../backup";
import { ConfirmButton } from "../training/shared";
import { todayIso } from "../../training/dates";

const fmtTime = (ms: number) =>
  new Date(ms).toLocaleString("fi-FI", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
const fmtSize = (b: number) => (b > 1_000_000 ? `${(b / 1_000_000).toFixed(1).replace(".", ",")} Mt` : `${Math.max(1, Math.round(b / 1000))} kt`);

const errText = (e: unknown) => String((e as Error)?.message ?? e);

/** Varmuuskopioiden asetukset (#27): kansio, viimeisin kopio, vienti ja palautus. */
export default function BackupSettings() {
  const [info, setInfo] = useState<BackupInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [restorePath, setRestorePath] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!isTauri()) return;
    backupInfo()
      .then(setInfo)
      .catch((e) => setStatus(`Varmuuskopioiden tietoja ei saatu: ${errText(e)}`));
  }, []);
  useEffect(reload, [reload]);

  async function run(label: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setStatus(null);
    try {
      await fn();
      setStatus(label);
      reload();
    } catch (e) {
      setStatus(`Virhe: ${errText(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function chooseDir() {
    const dir = await open({ directory: true, title: "Valitse varmuuskopiokansio" });
    if (typeof dir === "string") await run("Kansio vaihdettu.", () => setBackupDir(dir));
  }

  async function exportTo() {
    const to = await save({ title: "Vie varmuuskopio", defaultPath: `treeni-${todayIso()}.db`, filters: [{ name: "Tietokanta", extensions: ["db"] }] });
    if (to) await run(`Varmuuskopio viety: ${to}`, () => exportBackup(to));
  }

  async function pickRestore() {
    const file = await open({ title: "Valitse palautettava varmuuskopio", filters: [{ name: "Tietokanta", extensions: ["db"] }] });
    if (typeof file === "string") setRestorePath(file);
  }

  if (!isTauri())
    return (
      <section className="settings-section">
        <h3>Varmuuskopiot</h3>
        <p className="muted">Varmuuskopiot ovat käytössä vain sovelluksessa. Selaimessa data on vain tämän selaimen muistissa.</p>
      </section>
    );

  const latest = info?.files[0];
  return (
    <section className="settings-section">
      <h3>Varmuuskopiot</h3>
      <p className="muted">
        Sovellus tekee varmuuskopion automaattisesti kerran päivässä käynnistyessään ja aina ennen tietokannan päivitystä.{" "}
        {AUTO_KEEP} uusinta automaattista kopiota säilytetään.
      </p>
      <dl className="kv">
        <dt>Viimeisin kopio</dt>
        <dd>{latest ? `${fmtTime(latest.modifiedMs)} (${REASON_LABEL[reasonOf(latest.name) ?? ""] ?? latest.name})` : "ei vielä yhtään"}</dd>
        <dt>Kansio</dt>
        <dd className="path">
          {info?.dir ?? "…"} {info && !info.custom && <span className="muted">(oletus)</span>}
        </dd>
      </dl>
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={() => run("Varmuuskopio tehty.", () => backupNow("kasin"))}>
          Tee varmuuskopio nyt
        </button>
        <button className="btn" disabled={busy} onClick={chooseDir}>
          Vaihda kansio…
        </button>
        {info?.custom && (
          <button className="btn" disabled={busy} onClick={() => run("Oletuskansio käytössä.", () => setBackupDir(null))}>
            Käytä oletuskansiota
          </button>
        )}
        <button className="btn" disabled={busy} onClick={exportTo}>
          Vie tiedostoon…
        </button>
        <button className="btn" disabled={busy} onClick={pickRestore}>
          Palauta tiedostosta…
        </button>
      </div>

      {restorePath && (
        <div className="banner warn">
          <span>
            Palautetaanko <strong className="path">{restorePath}</strong>? Nykyinen data korvataan kopion datalla. Nykyisestä tehdään ensin
            varmuuskopio, ja sovellus käynnistyy uudelleen.
          </span>
          <ConfirmButton question="Varmasti?" onConfirm={() => run("Palautetaan…", () => restoreBackup(restorePath))}>
            Palauta
          </ConfirmButton>
          <button className="btn" onClick={() => setRestorePath(null)}>
            Peru
          </button>
        </div>
      )}
      {status && <p className="hint-text">{status}</p>}

      {info && info.files.length > 0 && (
        <table className="backups">
          <thead>
            <tr>
              <th>Aika</th>
              <th>Tyyppi</th>
              <th>Koko</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {info.files.slice(0, 20).map((f) => (
              <tr key={f.path}>
                <td>{fmtTime(f.modifiedMs)}</td>
                <td>{REASON_LABEL[reasonOf(f.name) ?? ""] ?? f.name}</td>
                <td>{fmtSize(f.size)}</td>
                <td>
                  <button className="btn" disabled={busy} onClick={() => setRestorePath(f.path)}>
                    Palauta…
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
