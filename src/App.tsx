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
import { startZoom } from "./zoom";
import { startSync } from "./sync/desktop";
import { onNavigate, type SettingsSection, type TabId } from "./nav";
import "./App.css";

// Asetukset ei ole tässä listassa: se on ⚙-kuvake yläpalkin oikeassa reunassa.
const TABS: { id: TabId; label: string }[] = [
  { id: "home", label: "Tänään" },
  { id: "program", label: "Treeni" },
  { id: "diet", label: "Ruokavalio" },
  { id: "exercises", label: "Liikkeet" },
];

export default function App() {
  const [active, setActive] = useState<TabId>("home");
  const [section, setSection] = useState<SettingsSection | undefined>(undefined);

  useEffect(
    () =>
      onNavigate((tab, s) => {
        setActive(tab);
        setSection(s);
      }),
    [],
  );
  const open = (tab: TabId) => {
    setActive(tab);
    setSection(undefined);
  };

  useEffect(() => {
    syncExercises().catch((e) => console.error("Liikkeiden synkronointi epäonnistui", e));
    // Päivittäinen varmuuskopio (#27): ei hidasta käynnistystä, virhe vain lokiin.
    dailyBackup().catch((e) => console.error("Automaattinen varmuuskopio epäonnistui", e));
    // Isolla näytöllä näkymä suurennetaan automaattisesti (#119).
    const stopZoom = startZoom();
    // Treenimuistutukset (#51) toimivat myös, kun ikkuna on piilossa ilmaisinalueella.
    const stopReminders = startReminders();
    // Pilvisynkka puhelimen kanssa (#127), jos se on otettu käyttöön asetuksista.
    const stopSync = startSync();
    return () => {
      stopZoom();
      stopReminders();
      stopSync();
    };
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
              onClick={() => open(t.id)}
            >
              {t.label}
            </button>
          ))}
          <button
            role="tab"
            aria-selected={active === "settings"}
            aria-label="Asetukset"
            title="Asetukset"
            className={active === "settings" ? "tab gear active" : "tab gear"}
            onClick={() => open("settings")}
          >
            ⚙
          </button>
        </nav>
      </header>
      <UpdateBanner />
      <main className="content">
        {active === "home" && <HomeView go={open} />}
        {active === "program" && <ProgramView />}
        {active === "diet" && <DietView />}
        {active === "exercises" && <ExercisesView />}
        {active === "settings" && <SettingsView section={section} />}
      </main>
      <BreakReminder />
    </div>
  );
}
