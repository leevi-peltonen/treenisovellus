import { useEffect, useState } from "react";
import InventoryEditor from "../components/InventoryEditor";
import BackupSettings from "./settings/BackupSettings";
import PreferenceSettings from "./settings/PreferenceSettings";
import ReminderSettings from "./settings/ReminderSettings";
import VoiceSettings from "./settings/VoiceSettings";
import ExportSettings from "./settings/ExportSettings";
import { getInventory, saveInventory } from "../training/repo";
import type { Inventory } from "../training/inventory";

/** Välinevarasto: tallentuu heti, kun jotain muutetaan. */
function InventorySettings() {
  const [inv, setInv] = useState<Inventory | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => {
    getInventory()
      .then(setInv)
      .catch((e) => setStatus(`Välineiden lataus epäonnistui: ${String(e?.message ?? e)}`));
  }, []);

  async function change(next: Inventory) {
    setInv(next);
    try {
      await saveInventory(next);
      setStatus("Tallennettu.");
    } catch (e) {
      setStatus(`Tallennus epäonnistui: ${String((e as Error)?.message ?? e)}`);
    }
  }

  return (
    <section className="settings-section">
      <h3>Välineet ja painot</h3>
      <p className="muted">
        Painoehdotukset pyöristetään näihin painoihin. Kun suurin paino tulee vastaan, progressio jatkuu toistoilla ja sarjoilla. Uudet
        välineet otetaan liikevalinnoissa käyttöön, kun luot uuden ohjelman tai jakson.
      </p>
      {inv ? <InventoryEditor value={inv} onChange={change} /> : <p className="muted">Ladataan…</p>}
      {status && <p className="hint-text">{status}</p>}
    </section>
  );
}

/** Asetukset-välilehti: välineet, mieltymykset, muistutukset ja varmuuskopiot. */
export default function SettingsView() {
  return (
    <div className="settings">
      <h2>Asetukset</h2>
      <InventorySettings />
      <PreferenceSettings />
      <VoiceSettings />
      <ReminderSettings />
      <ExportSettings />
      <BackupSettings />
    </div>
  );
}
