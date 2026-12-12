import { useEffect, useState } from "react";
import { busy, getReminderSettings, nextReminderAt, REMINDER_CHANGED, SNOOZE_MIN, type ReminderSettings } from "../../stretching/reminder";
import { LAST_BREAK_KEY } from "../../stretching/repo";
import { planRoutine } from "../../stretching/plan";
import type { Routine } from "../../stretching/generator";
import StretchSession from "./StretchSession";
import "./stretching.css";

const SNOOZE_KEY = "treeni.breakSnoozeUntil";
const num = (key: string) => {
  const v = Number(localStorage.getItem(key));
  return v > 0 ? v : null;
};

/** Näyttää Windowsin ilmoituksen, jos sovellus saa käyttää ilmoituksia (#51 tuo Tauri-pluginin). */
function systemNotify(title: string, body: string, onClick: () => void) {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const n = new Notification(title, { body });
    n.onclick = () => {
      window.focus();
      onClick();
    };
  } catch {
    /* ilmoitukset eivät ole käytettävissä */
  }
}

/**
 * Taukomuistutus istumatyöhön: tarkistaa minuutin välein, onko aika nousta, ja näyttää
 * kortin, josta taukojumppa alkaa yhdellä painalluksella. Asetukset Treeni → Venyttely.
 */
export default function BreakReminder() {
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [due, setDue] = useState(false);
  const [routine, setRoutine] = useState<Routine | null>(null);

  useEffect(() => {
    const load = () => getReminderSettings().then(setSettings);
    load();
    window.addEventListener(REMINDER_CHANGED, load);
    return () => window.removeEventListener(REMINDER_CHANGED, load);
  }, []);

  useEffect(() => {
    if (!settings?.enabled) return setDue(false);
    const check = () => {
      const at = nextReminderAt(settings, new Date(), num(LAST_BREAK_KEY), num(SNOOZE_KEY));
      const isDue = at !== null && Date.now() >= at && !busy();
      setDue((was) => {
        if (isDue && !was) systemNotify("Aika nousta: 3 min taukojumppa", "Avaa sovellus ja aloita taukojumppa.", start);
        return isDue;
      });
    };
    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [settings]);

  function start() {
    planRoutine("taukojumppa", 3).then((r) => {
      setDue(false);
      setRoutine(r);
    });
  }

  function snooze() {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MIN * 60_000));
    setDue(false);
  }

  return (
    <>
      {due && !routine && (
        <div className="break-banner" role="alert">
          <strong>Aika nousta: 3 min taukojumppa</strong>
          <span className="muted small">Lonkankoukistajat, rintaranka ja niska kiittävät.</span>
          <div className="row">
            <button className="btn primary" onClick={start}>
              Aloita taukojumppa
            </button>
            <button className="btn" onClick={snooze}>
              Myöhemmin
            </button>
          </div>
        </div>
      )}
      {routine && (
        <StretchSession
          routine={routine}
          onClose={() => {
            // Keskeytettykin tauko siirtää seuraavaa muistutusta, ettei se tule heti uudelleen.
            if (!localStorage.getItem(LAST_BREAK_KEY) || Number(localStorage.getItem(LAST_BREAK_KEY)) < Date.now() - 60_000) snooze();
            setRoutine(null);
          }}
        />
      )}
    </>
  );
}
