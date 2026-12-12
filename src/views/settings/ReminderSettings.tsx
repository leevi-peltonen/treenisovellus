import { useEffect, useState } from "react";
import { isTauri } from "../../db";
import { autostartEnabled, getReminderSettings, notify, saveReminderSettings, setAutostart, type ReminderSettings as Settings } from "../../reminders";

/** Muistutukset ja käynnistys Windowsin mukana (#51). */
export default function ReminderSettings() {
  const [s, setS] = useState<Settings | null>(null);
  const [auto, setAuto] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const desktop = isTauri();

  useEffect(() => {
    if (!desktop) return;
    Promise.all([getReminderSettings(), autostartEnabled()])
      .then(([r, a]) => {
        setS(r);
        setAuto(a);
      })
      .catch((e) => setStatus(`Asetusten lataus epäonnistui: ${String(e?.message ?? e)}`));
  }, [desktop]);

  async function save(next: Settings) {
    setS(next);
    try {
      await saveReminderSettings(next);
      setStatus("Tallennettu.");
    } catch (e) {
      setStatus(`Tallennus epäonnistui: ${String((e as Error)?.message ?? e)}`);
    }
  }

  async function toggleAuto(on: boolean) {
    try {
      await setAutostart(on);
      setAuto(on);
      setStatus(on ? "Sovellus käynnistyy Windowsin mukana ilmaisinalueelle." : "Käynnistys Windowsin mukana poistettu.");
    } catch (e) {
      setStatus(`Muutos epäonnistui: ${String((e as Error)?.message ?? e)}`);
    }
  }

  return (
    <section className="settings-section">
      <h3>Muistutukset</h3>
      {!desktop && <p className="muted">Muistutukset ja käynnistys Windowsin mukana toimivat vain työpöytäsovelluksessa.</p>}
      {desktop && s && (
        <>
          <label className="check-row">
            <input type="checkbox" checked={s.enabled} onChange={(e) => save({ ...s, enabled: e.target.checked })} />
            Muistuta treenipäivinä, jos treeni on vielä tekemättä
          </label>
          <div className="row">
            <label>
              Kellonaika{" "}
              <input type="time" value={s.time} disabled={!s.enabled} onChange={(e) => e.target.value && save({ ...s, time: e.target.value })} />
            </label>
            <button
              className="btn"
              onClick={() =>
                notify("Treenipäivä", "Näin muistutus näkyy.").then((ok) => setStatus(ok ? "Testi-ilmoitus lähetetty." : "Ilmoituksia ei sallittu Windowsin asetuksissa."))
              }
            >
              Kokeile ilmoitusta
            </button>
          </div>
          <p className="hint-text">
            Kun muistutukset ovat päällä, ikkunan sulkeminen pienentää sovelluksen ilmaisinalueelle, jotta muistutus ehtii tulla. Sovelluksen saa
            kokonaan kiinni ilmaisinalueen kuvakkeen valikosta (Lopeta).
          </p>
          <label className="check-row">
            <input type="checkbox" checked={auto} onChange={(e) => toggleAuto(e.target.checked)} />
            Käynnistä Windowsin mukana pienennettynä ilmaisinalueelle
          </label>
        </>
      )}
      {status && <p className="hint-text">{status}</p>}
    </section>
  );
}
