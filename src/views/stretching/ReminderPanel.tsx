import { useEffect, useState } from "react";
import { DEFAULT_REMINDER, getReminderSettings, INTERVALS, plannedBreaks, saveReminderSettings, type ReminderSettings } from "../../stretching/reminder";
import { WEEKDAY_SHORT } from "../../training/dates";

/** Taukomuistutuksen asetukset (#65). */
export default function ReminderPanel() {
  const [s, setS] = useState<ReminderSettings>(DEFAULT_REMINDER);
  useEffect(() => {
    getReminderSettings().then(setS);
  }, []);
  const update = (change: Partial<ReminderSettings>) => {
    const next = { ...s, ...change };
    setS(next);
    saveReminderSettings(next).catch(() => undefined);
  };
  const hours = Array.from({ length: 24 }, (_, h) => h);

  return (
    <section className="settings-section">
      <h3>Taukomuistutus</h3>
      <label className="checks" style={{ marginTop: 0 }}>
        <input type="checkbox" checked={s.enabled} onChange={(e) => update({ enabled: e.target.checked })} /> Muistuta nousemaan tuolilta työaikana
      </label>
      <div className="row" style={{ flexWrap: "wrap", marginTop: "0.5rem", opacity: s.enabled ? 1 : 0.6 }}>
        <span>Väli</span>
        <div className="segmented" role="group" aria-label="Muistutusväli">
          {INTERVALS.map((m) => (
            <button key={m} className={m === s.intervalMin ? "active" : ""} onClick={() => update({ intervalMin: m })}>
              {m} min
            </button>
          ))}
        </div>
        {/* Alku ja loppu pysyvät samalla rivillä, kun rivi rivittyy kapeassa ikkunassa. */}
        <span className="row" style={{ margin: 0, gap: "0.4rem", flexWrap: "nowrap" }}>
          <span>Työaika</span>
          <select aria-label="Työaika alkaa" value={s.startHour} onChange={(e) => update({ startHour: Number(e.target.value) })}>
            {hours.map((h) => (
              <option key={h} value={h}>
                {h}.00
              </option>
            ))}
          </select>
          –
          <select aria-label="Työaika päättyy" value={s.endHour} onChange={(e) => update({ endHour: Number(e.target.value) })}>
            {hours.filter((h) => h > s.startHour).map((h) => (
              <option key={h} value={h}>
                {h}.00
              </option>
            ))}
          </select>
        </span>
      </div>
      <div className="checks">
        {WEEKDAY_SHORT.map((d, i) => (
          <label key={d}>
            <input
              type="checkbox"
              checked={s.weekdays.includes(i + 1)}
              onChange={(e) => update({ weekdays: e.target.checked ? [...s.weekdays, i + 1].sort() : s.weekdays.filter((x) => x !== i + 1) })}
            />{" "}
            {d}
          </label>
        ))}
      </div>
      <p className="muted small">
        Noin {plannedBreaks(s)} taukoa päivässä. Muistutus tulee Windows-ilmoituksena ja sovelluksen kulmaan, ei treenin tai venyttelyn aikana. Kun muistutus on päällä, ikkunan sulkeminen pienentää sovelluksen ilmaisinalueelle, josta taukojumpan voi aloittaa myös itse.
        "Myöhemmin" siirtää muistutusta 15 minuuttia.
      </p>
    </section>
  );
}
