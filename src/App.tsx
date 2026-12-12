import { useState } from "react";
import ExercisesView from "./views/ExercisesView";
import ProgramView from "./views/ProgramView";
import DietView from "./views/DietView";
import "./App.css";

const TABS = [
  { id: "exercises", label: "Liikkeet", View: ExercisesView },
  { id: "program", label: "Treeniohjelma", View: ProgramView },
  { id: "diet", label: "Ruokavalio", View: DietView },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function App() {
  const [active, setActive] = useState<TabId>("exercises");
  const current = TABS.find((t) => t.id === active)!;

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
      <main className="content">
        <current.View />
      </main>
    </div>
  );
}
