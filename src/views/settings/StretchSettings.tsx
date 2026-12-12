import { useEffect, useState } from "react";
import { getStretchGoal, saveStretchGoal, type StretchGoal } from "../../stretching/repo";
import ReminderPanel from "../stretching/ReminderPanel";

/** Venyttely ja tauot: viikkotavoite ja taukomuistutus (#65). */
export default function StretchSettings() {
  const [goal, setGoal] = useState<StretchGoal | null>(null);
  useEffect(() => {
    getStretchGoal().then(setGoal).catch(() => undefined);
  }, []);
  const update = (g: StretchGoal) => {
    setGoal(g);
    saveStretchGoal(g).catch(() => undefined);
  };

  return (
    <>
      <section className="settings-section">
        <h3>Venyttelyn viikkotavoite</h3>
        {goal ? (
          <div className="row" style={{ flexWrap: "wrap" }}>
            <label>
              Lantion asento -rutiini{" "}
              <select value={goal.pelvisPerWeek} onChange={(e) => update({ ...goal, pelvisPerWeek: Number(e.target.value) })}>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>{" "}
              kertaa viikossa
            </label>
            <label className="checks" style={{ marginTop: 0 }}>
              <input type="checkbox" checked={goal.breaksOnWorkdays} onChange={(e) => update({ ...goal, breaksOnWorkdays: e.target.checked })} /> Taukojumppa
              työpäivinä
            </label>
          </div>
        ) : (
          <p className="muted">Ladataan…</p>
        )}
      </section>
      <ReminderPanel />
    </>
  );
}
