/** Sovelluksen päävälilehdet. */
export type TabId = "home" | "program" | "diet" | "exercises" | "settings";

/** Asetussivun ryhmät. */
export type SettingsSection = "minä" | "välineet" | "treeni" | "ruokavalio" | "venyttely" | "ääni" | "näkymä" | "puhelin" | "tiedot";

const NAVIGATE = "app:navigate";

interface NavigateDetail {
  tab: TabId;
  section?: SettingsSection;
}

/** Siirtyy välilehdelle mistä tahansa näkymästä, esim. "Muuta asetuksissa" -linkistä. */
export function navigate(tab: TabId, section?: SettingsSection) {
  window.dispatchEvent(new CustomEvent<NavigateDetail>(NAVIGATE, { detail: { tab, section } }));
}

/** Kuuntelee navigate()-kutsuja; palauttaa kuuntelun lopetuksen. */
export function onNavigate(handler: (tab: TabId, section?: SettingsSection) => void): () => void {
  const listener = (e: Event) => {
    const d = (e as CustomEvent<NavigateDetail>).detail;
    handler(d.tab, d.section);
  };
  window.addEventListener(NAVIGATE, listener);
  return () => window.removeEventListener(NAVIGATE, listener);
}
