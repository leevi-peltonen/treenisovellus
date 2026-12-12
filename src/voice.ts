/**
 * Ääniohjaus (#88): sovellus puhuu suomeksi treenin ja venyttelyn aikana, jotta näyttöä ei
 * tarvitse katsoa kesken sarjan. Käyttää selaimen/WebView2:n puhesynteesiä (Windowsin omat
 * äänet), joten riippuvuuksia ei tarvita. Ilman suomenkielistä ääntä sovellus ei puhu, vaan
 * käyttää pelkkiä äänimerkkejä, koska englantilainen ääni lukisi suomea väärin.
 */
import { fmtNum } from "./training/format";

const KEY = "treeni.voice";
const VOLUME_KEY = "treeni.voiceVolume";

export const voiceEnabled = () => localStorage.getItem(KEY) === "1";
export const setVoiceEnabled = (on: boolean) => localStorage.setItem(KEY, on ? "1" : "0");

/** Äänenvoimakkuus 0–1. */
export function voiceVolume(): number {
  const v = Number(localStorage.getItem(VOLUME_KEY));
  return localStorage.getItem(VOLUME_KEY) !== null && v >= 0 && v <= 1 ? v : 1;
}
export const setVoiceVolume = (v: number) => localStorage.setItem(VOLUME_KEY, String(Math.min(1, Math.max(0, v))));

const synth = (): SpeechSynthesis | null => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);

/** Suomenkielinen ääni, jos koneessa on sellainen (Windowsissa esim. Heidi tai Harri). */
export function finnishVoice(): SpeechSynthesisVoice | null {
  const s = synth();
  if (!s) return null;
  return s.getVoices().find((v) => v.lang.toLowerCase().startsWith("fi")) ?? null;
}

/** Äänet latautuvat Chromiumissa viiveellä: lupaus täyttyy, kun lista on saatavilla (tai 2 s jälkeen). */
export function voicesReady(): Promise<SpeechSynthesisVoice | null> {
  const s = synth();
  if (!s) return Promise.resolve(null);
  if (s.getVoices().length) return Promise.resolve(finnishVoice());
  return new Promise((resolve) => {
    const done = () => {
      s.removeEventListener("voiceschanged", done);
      resolve(finnishVoice());
    };
    s.addEventListener("voiceschanged", done);
    setTimeout(done, 2000);
  });
}

/**
 * Sanoo tekstin, jos ääniohjaus on päällä ja suomenkielinen ääni löytyy. `interrupt` katkaisee
 * edellisen lauseen (esim. uusi sarja alkaa ennen kuin edellinen ohje on luettu loppuun).
 */
export function say(text: string, interrupt = false): boolean {
  const s = synth();
  const voice = finnishVoice();
  if (!s || !voice || !voiceEnabled()) return false;
  try {
    if (interrupt) s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.volume = voiceVolume();
    u.rate = 1.05;
    s.speak(u);
    return true;
  } catch {
    return false;
  }
}

/** Lopettaa puheen (esim. treenitilasta poistuttaessa). */
export function hush() {
  synth()?.cancel();
}

// --- Puhuttavat lauseet (puhtaita, jotta niitä voi testata) ----------------------------------

const kg = (w: number) => `${fmtNum(w, 2)} kiloa`;

/** Sarjan aloitus, esim. "Sarja 2 kolmesta. 10 toistoa, 12,5 kiloa." */
export function setCue(o: { setNo: number; total: number; warmup: boolean; reps: number | null; timed: boolean; weightKg: number | null }): string {
  const head = o.warmup ? `Lämmittelysarja ${o.setNo}.` : `Sarja ${o.setNo} ${ordinalOf(o.total)}.`;
  const amount = o.reps === null ? "" : o.timed ? ` ${o.reps} sekuntia` : ` ${o.reps} ${o.reps === 1 ? "toisto" : "toistoa"}`;
  const weight = o.weightKg ? `, ${kg(o.weightKg)}` : "";
  return `${head}${amount}${weight}${amount || weight ? "." : ""}`.trim();
}

/** "kolmesta", "neljästä" ... luvuille 1–10, muuten "yhteensä N". */
function ordinalOf(n: number): string {
  const words = ["", "yhdestä", "kahdesta", "kolmesta", "neljästä", "viidestä", "kuudesta", "seitsemästä", "kahdeksasta", "yhdeksästä", "kymmenestä"];
  return words[n] ?? `, yhteensä ${n}`;
}

/** Uuden liikkeen aloitus. */
export const exerciseCue = (name: string, sets: number) => `Seuraava liike: ${name}. ${sets} ${sets === 1 ? "sarja" : "sarjaa"}.`;

/** Levon lopun varoitus ja loppu. */
export const REST_WARNING = "Viisi sekuntia, valmistaudu.";
export const REST_OVER = "Lepo ohi.";

/** Venytyksen aloitus, esim. "Kyyhkyasento, vasen puoli. 30 sekuntia." */
export function stretchCue(o: { name: string; side: "vasen" | "oikea" | null; seconds: number; reps: number | null }): string {
  const side = o.side ? `, ${o.side} puoli` : "";
  const dose = o.reps ? `${o.reps} toistoa` : `${Math.round(o.seconds)} sekuntia`;
  return `${o.name}${side}. ${dose}.`;
}
export const SIDE_SWITCH = "Vaihda puolta.";
export const STRETCH_DONE = "Venyttely valmis. Hyvää työtä.";

// --- Kuntopiiri (#90) -------------------------------------------------------------

/** Työjakson alku, esim. "Kahvakuulaheilautus, 40 sekuntia." */
export const circuitWorkCue = (name: string, seconds: number) => `${name}, ${seconds} sekuntia.`;
/** Lepojakson alku, esim. "Lepo. Seuraavaksi punnerrus." */
export const circuitRestCue = (next: string, roundNo: number | null) =>
  roundNo ? `Kierros ${roundNo} alkaa pian. Seuraavaksi ${next.toLowerCase()}.` : `Lepo. Seuraavaksi ${next.toLowerCase()}.`;
export const CIRCUIT_DONE = "Kuntopiiri valmis. Hyvää työtä.";
