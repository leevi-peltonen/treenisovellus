/** Ohjatun venyttelyn äänimerkit (Web Audio, ei äänitiedostoja). */

const KEY = "treeni.stretchSound";

export const soundEnabled = () => localStorage.getItem(KEY) !== "0";
export const setSoundEnabled = (on: boolean) => localStorage.setItem(KEY, on ? "1" : "0");

let ctx: AudioContext | null = null;

/** Soittaa sävelet (Hz) peräkkäin. Ei tee mitään, jos äänet on kytketty pois. */
export function tones(freqs: number[], gap = 0.18) {
  if (!soundEnabled()) return;
  try {
    ctx ??= new AudioContext();
    const c = ctx;
    freqs.forEach((f, i) => {
      const t = c.currentTime + i * gap;
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.17);
    });
  } catch {
    /* ääni ei ole käytettävissä */
  }
}

/** Puolen vaihto: kaksi samaa ääntä. */
export const sideBeep = () => tones([660, 660]);
/** Venytys päättyi: nouseva kolmisointu. */
export const doneBeep = () => tones([523, 659, 784]);
/** Pito alkaa: yksi lyhyt ääni. */
export const startBeep = () => tones([880]);
