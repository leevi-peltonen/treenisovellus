import { useEffect, useState } from "react";
import type { Update } from "@tauri-apps/plugin-updater";
import { isTauri } from "../db";

type Status =
  | { kind: "idle" }
  | { kind: "available"; update: Update }
  | { kind: "working"; update: Update; text: string }
  | { kind: "error"; update: Update; text: string };

/**
 * Tarkistaa käynnistyksessä, onko GitHubissa uudempi versio, ja tarjoaa päivitystä.
 * Ennen asennusta otetaan varmuuskopio tietokannasta, koska uusi versio voi ajaa migraatioita.
 */
export default function UpdateBanner() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    import("@tauri-apps/plugin-updater")
      .then(({ check }) => check())
      .then((update) => {
        if (alive && update) setStatus({ kind: "available", update });
      })
      // Verkkoyhteyden puuttuminen tai puuttuva julkaisu ei saa haitata käyttöä.
      .catch((e) => console.warn("Päivitysten tarkistus epäonnistui", e));
    return () => {
      alive = false;
    };
  }, []);

  if (status.kind === "idle") return null;
  const { update } = status;

  async function install() {
    try {
      setStatus({ kind: "working", update, text: "Varmuuskopioidaan tietokantaa…" });
      await backupBeforeUpdate();
      let total = 0;
      let done = 0;
      setStatus({ kind: "working", update, text: "Ladataan päivitystä…" });
      await update.downloadAndInstall((e) => {
        if (e.event === "Started") total = e.data.contentLength ?? 0;
        if (e.event === "Progress") {
          done += e.data.chunkLength;
          if (total) setStatus({ kind: "working", update, text: `Ladataan päivitystä… ${Math.round((done / total) * 100)} %` });
        }
        if (e.event === "Finished") setStatus({ kind: "working", update, text: "Asennetaan…" });
      });
      // Windowsilla asennusohjelma sulkee sovelluksen itse; muualla käynnistetään uudelleen.
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (e) {
      setStatus({ kind: "error", update, text: `Päivitys epäonnistui: ${String((e as Error)?.message ?? e)}` });
    }
  }

  return (
    <div className="update-banner" role="status">
      <span>
        <strong>Uusi versio {update.version} on saatavilla.</strong>{" "}
        {status.kind === "available" && <span className="sub">Nykyinen versio {update.currentVersion}.</span>}
        {status.kind === "working" && <span className="sub">{status.text}</span>}
        {status.kind === "error" && <span className="error">{status.text}</span>}
      </span>
      {status.kind !== "working" && (
        <span className="row small">
          <button className="btn primary" onClick={install}>
            {status.kind === "error" ? "Yritä uudelleen" : "Päivitä nyt"}
          </button>
          <button className="btn" onClick={() => setStatus({ kind: "idle" })}>
            Myöhemmin
          </button>
        </span>
      )}
    </div>
  );
}

async function backupBeforeUpdate(): Promise<void> {
  const { backupNow } = await import("../backup");
  await backupNow("ennen-paivitysta");
}
