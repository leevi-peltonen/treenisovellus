import { useEffect, useState } from "react";
import ExercisesView from "./views/ExercisesView";
import ProgramView from "./views/ProgramView";
import DietView from "./views/DietView";
import SettingsView from "./views/SettingsView";
import HomeView from "./views/HomeView";
import { syncExercises } from "./exerciseStore";
import { dailyBackup } from "./backup";
import BreakReminder from "./views/stretching/BreakReminder";
import UpdateBanner from "./components/UpdateBanner";
import { startReminders } from "./reminders";
import "./App.css";

// Tänään-etusivu (#91) saa navigointifunktion, muut näkymät eivät tarvitse propseja.
const TABS = [
  { id: "home", label: "Tänään", View: null },
  { id: "program", label: "Treeni", View: ProgramView },
  { id: "exercises", label: "Liikkeet", View: ExercisesView },
  { id: "diet", label: "Ruokavalio", View: DietView },
  { id: "settings", label: "Asetukset", View: SettingsView },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function App() {
  const [active, setActive] = useState<TabId>("home");
  const current = TABS.find((t) => t.id === active)!;

  useEffect(() => {
    syncExercises().catch((e) => console.error("Liikkeiden synkronointi epäonnistui", e));
    // Päivittäinen varmuuskopio (#27): ei hidasta käynnistystä, virhe vain lokiin.
    dailyBackup().catch((e) => console.error("Automaattinen varmuuskopio epäonnistui", e));
    // Treenimuistutukset (#51) toimivat myös, kun ikkuna on piilossa ilmaisinalueella.
    return startReminders();
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <h1>Treenisovellus</h1>
        <nav className="tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={t.id === active}
              className={t.id === active ? "tab active" : "tab"}
              onClick={() => setActive(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <UpdateBanner />
      <main className="content">
        {current.View ? <current.View /> : <HomeView go={setActive} />}
      </main>
      <BreakReminder />
    </div>
  );
}
