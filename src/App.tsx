import { useEffect, useState } from "react";
import ExercisesView from "./views/ExercisesView";
import ProgramView from "./views/ProgramView";
import DietView from "./views/DietView";
import { syncExercises } from "./exerciseStore";
import UpdateBanner from "./components/UpdateBanner";
import "./App.css";

const TABS = [
  { id: "program", label: "Treeni", View: ProgramView },
  { id: "exercises", label: "Liikkeet", View: ExercisesView },
  { id: "diet", label: "Ruokavalio", View: DietView },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function App() {
  const [active, setActive] = useState<TabId>("program");
  const current = TABS.find((t) => t.id === active)!;

  useEffect(() => {
    syncExercises().catch((e) => console.error("Liikkeiden synkronointi epäonnistui", e));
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
        <current.View />
      </main>
    </div>
  );
}
