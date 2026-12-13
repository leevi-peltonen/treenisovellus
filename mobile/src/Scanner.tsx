import { useEffect, useRef, useState } from "react";
import { BarcodeDetector, prepareZXingModule } from "barcode-detector/ponyfill";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";

// Lukijan wasm-tiedosto tarjoillaan sovelluksen omasta osoitteesta (ei CDN:stä), jotta
// service worker voi tallentaa sen ja skannaus toimii kaupassa ilman nettiä (#123).
prepareZXingModule({
  overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path) },
});

/** Sama koodi ohitetaan näin pitkään, ettei yksi pakkaus kirjaudu monta kertaa. */
const REPEAT_MS = 2000;

/**
 * Kameralukija QR-koodeille ja elintarvikkeiden viivakoodeille (#106, #123). Safari ei tue
 * BarcodeDetector-rajapintaa oletuksena, joten lukijana on zxing-wasm `barcode-detector`-kirjaston
 * kautta. Kamera pysyy päällä, joten tuotteita voi skannata peräkkäin; `paused` pysäyttää luvun
 * esimerkiksi tuntemattoman koodin kysymisen ajaksi.
 */
export default function Scanner({ onCode, paused = false }: { onCode: (text: string, format: string) => void; paused?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(0);
  const onCodeRef = useRef(onCode);
  const pausedRef = useRef(paused);
  useEffect(() => {
    onCodeRef.current = onCode;
    pausedRef.current = paused;
  }, [onCode, paused]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    let last = { text: "", at: 0 };
    const detector = new BarcodeDetector({ formats: ["qr_code", "ean_13", "ean_8", "upc_a"] });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    function stop() {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    }

    async function scan() {
      const v = video.current;
      if (stopped || !v || !ctx) return;
      if (pausedRef.current) {
        // Kysymyksen jälkeen sama pakkaus on yhä kameran edessä: sitä ei kirjata uudelleen.
        last.at = Date.now();
      } else if (v.readyState >= v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
        // Kuvan keskiosa täydellä tarkkuudella: viivakoodin viivat ovat ohuita, eikä
        // pienennetty kuva riitä, mutta koko kuvan luku olisi hidas.
        const w = Math.round(v.videoWidth * 0.8);
        const h = Math.round(v.videoHeight * 0.6);
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, w, h);
        try {
          const found = await detector.detect(canvas);
          const hit = found.find((b) => b.rawValue);
          const now = Date.now();
          if (hit && !stopped && !pausedRef.current && (hit.rawValue !== last.text || now - last.at > REPEAT_MS)) {
            last = { text: hit.rawValue, at: now };
            setFlash((f) => f + 1);
            beep();
            onCodeRef.current(hit.rawValue, hit.format);
          } else if (hit) {
            last.at = now;
          }
        } catch {
          // Yksittäinen epäonnistunut kuva ei haittaa; seuraava yritetään hetken päästä.
        }
      }
      if (!stopped) timer = window.setTimeout(() => void scan(), 160);
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Kamera ei ole käytettävissä tässä selaimessa. Kirjoita koodi alla olevaan kenttään.");
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const v = video.current;
        if (!v) return;
        v.srcObject = s;
        return v.play().then(() => void scan());
      })
      .catch((e: unknown) => {
        if (stopped) return;
        const name = e instanceof DOMException ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "Kameran käyttö on estetty. Salli kamera, kun sovellus kysyy, tai iPhonen asetuksista: Asetukset → Sovellukset → Safari → Kamera."
            : "Kameraa ei saatu käyttöön. Kirjoita koodi alla olevaan kenttään.",
        );
      });
    return stop;
  }, []);

  return (
    <div className="scanner">
      {error ? (
        <p className="error">{error}</p>
      ) : (
        <div className={`viewfinder${paused ? " paused" : ""}`}>
          <video ref={video} playsInline muted autoPlay />
          <div className="frame" aria-hidden="true" />
          {flash > 0 && <div key={flash} className="flash" aria-hidden="true" />}
        </div>
      )}
    </div>
  );
}

let audio: AudioContext | null = null;

/**
 * Lyhyt piippaus onnistuneesta luvusta. iPhonen Safari ei värise verkkosovelluksessa, joten ääni
 * ja välähdys korvaavat sen. iOS sallii äänen vasta käyttäjän napautuksen jälkeen: `unlockBeep`
 * kutsutaan Skannaa-napista.
 */
export function unlockBeep(): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    audio = null;
  }
}

function beep(): void {
  if (!audio || audio.state !== "running") return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = 1400;
  gain.gain.setValueAtTime(0.15, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.12);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.12);
}
