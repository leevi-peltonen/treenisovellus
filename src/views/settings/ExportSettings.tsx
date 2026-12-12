import { useState } from "react";
import { exportAll } from "../../exporter";

/** Tietojen vienti (#92): kaikki omat tiedot CSV- ja JSON-tiedostoina. */
export default function ExportSettings() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setStatus(null);
    try {
      const r = await exportAll();
      setStatus(r.path ? `Viety ${r.files} tiedostoa: ${r.path}` : null);
    } catch (e) {
      setStatus(`Vienti epäonnistui: ${String((e as Error)?.message ?? e)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-section">
      <h3>Tietojen vienti</h3>
      <p className="muted">
        Treenit (jokainen sarja), ateriat, paino, venyttelyt ja liikkuvuustestit CSV-tiedostoina, jotka aukeavat suoraan Exceliin, sekä kaikki
        yhtenä JSON-tiedostona. Vienti ei muuta sovelluksen tietoja. Varmuuskopio koko tietokannasta on alempana.
      </p>
      <button className="btn" onClick={run} disabled={busy}>
        {busy ? "Viedään…" : "Vie tiedot…"}
      </button>
      {status && <p className="hint-text">{status}</p>}
    </section>
  );
}
