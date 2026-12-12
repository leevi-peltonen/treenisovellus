import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

/**
 * QR-koodin luku takakameralla (#106). Safari ei tue BarcodeDetector-rajapintaa, joten
 * kuvat luetaan canvasilta jsQR-kirjastolla.
 */
export default function Scanner({ onCode }: { onCode: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    function stop() {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    }

    function scan() {
      const v = video.current;
      if (stopped || !v || !ctx) return;
      if (v.readyState >= v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
        // Pienennetty kuva riittää näytöltä luettavalle koodille ja säästää akkua.
        const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
        if (found?.data) {
          stop();
          onCodeRef.current(found.data);
          return;
        }
      }
      timer = window.setTimeout(scan, 150);
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Kamera ei ole käytettävissä tässä selaimessa. Liitä linkki alla olevaan kenttään.");
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const v = video.current;
        if (!v) return;
        v.srcObject = s;
        return v.play().then(scan);
      })
      .catch((e: unknown) => {
        if (stopped) return;
        const name = e instanceof DOMException ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "Kameran käyttö on estetty. Salli kamera, kun sovellus kysyy, tai iPhonen asetuksista: Asetukset → Sovellukset → Safari → Kamera."
            : "Kameraa ei saatu käyttöön. Liitä linkki alla olevaan kenttään.",
        );
      });
    return stop;
  }, []);

  return (
    <div className="scanner">
      {error ? (
        <p className="error">{error}</p>
      ) : (
        <div className="viewfinder">
          <video ref={video} playsInline muted autoPlay />
          <div className="frame" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
