import { useEffect, useState } from "react";
import InventoryEditor from "../components/InventoryEditor";
import BackupSettings from "./settings/BackupSettings";
import PreferenceSettings from "./settings/PreferenceSettings";
import ReminderSettings from "./settings/ReminderSettings";
import VoiceSettings from "./settings/VoiceSettings";
import ExportSettings from "./settings/ExportSettings";
import ProfileSettings from "./settings/ProfileSettings";
import DietSettings from "./settings/DietSettings";
import StretchSettings from "./settings/StretchSettings";
import DisplaySettings from "./settings/DisplaySettings";
import SyncSettings from "./settings/SyncSettings";
import { getInventory, saveInventory } from "../training/repo";
import type { Inventory } from "../training/inventory";
import type { SettingsSection } from "../nav";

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

const SECTIONS: { id: SettingsSection; label: string }[] = [
  { id: "minä", label: "Minä ja tavoite" },
  { id: "välineet", label: "Välineet" },
  { id: "treeni", label: "Treeni" },
  { id: "ruokavalio", label: "Ruokavalio" },
  { id: "venyttely", label: "Venyttely ja tauot" },
  { id: "ääni", label: "Ääni ja ilmoitukset" },
  { id: "näkymä", label: "Näkymä" },
  { id: "puhelin", label: "Puhelin ja pilvi" },
  { id: "tiedot", label: "Tiedot ja varmuuskopiot" },
];

/** Asetukset (⚙): kaikki asetukset ryhmiteltyinä yhdessä paikassa. Kaikki tallentuu heti. */
export default function SettingsView({ section: initial }: { section?: SettingsSection }) {
  const [section, setSection] = useState<SettingsSection>(initial ?? "minä");
  // Toisesta näkymästä tuleva linkki voi avata tietyn ryhmän, vaikka asetukset olisivat jo auki.
  useEffect(() => {
    if (initial) setSection(initial);
  }, [initial]);

  return (
    <div className="settings">
      <nav className="settings-nav" aria-label="Asetusryhmät">
        <h2>Asetukset</h2>
        {SECTIONS.map((s) => (
          <button key={s.id} className={s.id === section ? "active" : ""} aria-current={s.id === section ? "page" : undefined} onClick={() => setSection(s.id)}>
            {s.label}
          </button>
        ))}
      </nav>
      <div className="settings-body">
        {section === "minä" && <ProfileSettings />}
        {section === "välineet" && <InventorySettings />}
        {section === "treeni" && <PreferenceSettings />}
        {section === "ruokavalio" && <DietSettings />}
        {section === "venyttely" && <StretchSettings />}
        {section === "ääni" && (
          <>
            <VoiceSettings />
            <ReminderSettings />
          </>
        )}
        {section === "näkymä" && <DisplaySettings />}
        {section === "puhelin" && <SyncSettings />}
        {section === "tiedot" && (
          <>
            <ExportSettings />
            <BackupSettings />
          </>
        )}
      </div>
    </div>
  );
}
