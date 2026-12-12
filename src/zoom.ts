/**
 * Näkymän koko (#119). Isolla näytöllä ilman Windowsin skaalausta (esim. 2560 px 100 %:lla)
 * teksti on pientä, joten sovellus suurentaa koko WebView-näkymää. Käytetään Taurin
 * WebView-zoomia eikä CSS:n zoomia, jotta mediakyselyt, 3D-katselimen hiiri ja fixed-elementit
 * näkevät saman, suurennetun leveyden. Valinta on laitekohtainen, joten se on localStoragessa.
 */
import { isTauri } from "./db";

export type ZoomChoice = "auto" | 1 | 1.1 | 1.25 | 1.5;

/** Valinnat Asetuksissa järjestyksessä; Ctrl + / Ctrl − liikkuu näiden välillä. */
export const ZOOM_STEPS = [1, 1.1, 1.25, 1.5] as const;

const KEY = "treeni.zoom";
/** Tätä leveämmässä ikkunassa (CSS-pikseleinä ilman suurennusta) automaattinen tila suurentaa. */
export const AUTO_ZOOM_FROM = 2200;

export function zoomChoice(): ZoomChoice {
  const v = localStorage.getItem(KEY);
  const n = Number(v);
  return (ZOOM_STEPS as readonly number[]).includes(n) ? (n as ZoomChoice) : "auto";
}

/** Automaattinen koko ikkunan leveydestä: 2560 px ilman skaalausta → 125 %, muuten 100 %. */
export function autoZoom(baseWidth: number): number {
  return baseWidth >= AUTO_ZOOM_FROM ? 1.25 : 1;
}

let applied = 1;
let listeners: (() => void)[] = [];

/** Tällä hetkellä käytössä oleva suurennus. */
export const currentZoom = () => applied;

/** Ikkunan leveys ilman sovelluksen omaa suurennusta. */
const baseWidth = () => window.innerWidth * applied;

async function apply(z: number) {
  if (Math.abs(z - applied) < 0.001) return;
  applied = z;
  if (isTauri()) {
    const { getCurrentWebview } = await import("@tauri-apps/api/webview");
    await getCurrentWebview().setZoom(z);
  }
  listeners.forEach((l) => l());
}

function target(choice: ZoomChoice = zoomChoice()): number {
  return choice === "auto" ? autoZoom(baseWidth()) : choice;
}

/** Tallentaa valinnan ja ottaa sen heti käyttöön. */
export function setZoomChoice(choice: ZoomChoice) {
  if (choice === "auto") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, String(choice));
  apply(target(choice)).catch((e) => console.error("Näkymän koon muutos epäonnistui", e));
}

/** Kuuntelee suurennuksen muutoksia (Asetukset näyttää nykyisen koon). */
export function onZoomChange(l: () => void): () => void {
  listeners.push(l);
  return () => {
    listeners = listeners.filter((x) => x !== l);
  };
}

/** Seuraava porras Ctrl + / Ctrl − -pikanäppäimille. */
export function stepZoom(current: number, dir: 1 | -1): ZoomChoice {
  const steps = ZOOM_STEPS as readonly number[];
  const i = steps.findIndex((s) => s >= current - 0.001);
  const at = i < 0 ? steps.length - 1 : i;
  const exact = Math.abs(steps[at] - current) < 0.001;
  const next = dir > 0 ? (exact ? at + 1 : at) : at - 1;
  return steps[Math.min(steps.length - 1, Math.max(0, next))] as ZoomChoice;
}

/**
 * Käynnistää näkymän koon hallinnan: automaattinen tila seuraa ikkunan kokoa ja Ctrl + / − / 0
 * vaihtavat kokoa. Palauttaa siivousfunktion.
 */
export function startZoom(): () => void {
  if (!isTauri()) return () => {};
  apply(target()).catch((e) => console.error("Näkymän koon asetus epäonnistui", e));

  let timer: number | undefined;
  const onResize = () => {
    window.clearTimeout(timer);
    // Odotetaan, että ikkunan koon muutos loppuu, ettei koko vaihtele kesken vetämisen.
    timer = window.setTimeout(() => {
      if (zoomChoice() === "auto") apply(target("auto")).catch(() => {});
    }, 250);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === "+" || e.key === "=" || e.code === "NumpadAdd") setZoomChoice(stepZoom(applied, 1));
    else if (e.key === "-" || e.code === "NumpadSubtract") setZoomChoice(stepZoom(applied, -1));
    else if (e.key === "0" || e.code === "Numpad0") setZoomChoice("auto");
    else return;
    e.preventDefault();
  };
  window.addEventListener("resize", onResize);
  window.addEventListener("keydown", onKey);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("keydown", onKey);
  };
}
