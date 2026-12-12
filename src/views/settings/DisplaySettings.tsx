import { useEffect, useState } from "react";
import { isTauri } from "../../db";
import { AUTO_ZOOM_FROM, currentZoom, onZoomChange, setZoomChoice, zoomChoice, ZOOM_STEPS, type ZoomChoice } from "../../zoom";

const pct = (z: number) => `${Math.round(z * 100)} %`;

/** Näkymän koko (#119): automaattinen tai kiinteä suurennus. Tallentuu heti. */
export default function DisplaySettings() {
  const [choice, setChoice] = useState<ZoomChoice>(zoomChoice);
  const [now, setNow] = useState(currentZoom);
  useEffect(() => onZoomChange(() => {
    setNow(currentZoom());
    setChoice(zoomChoice());
  }), []);

  const options: { value: ZoomChoice; label: string }[] = [{ value: "auto", label: "Automaattinen" }, ...ZOOM_STEPS.map((z) => ({ value: z as ZoomChoice, label: pct(z) }))];

  return (
    <section className="settings-section">
      <h3>Näkymän koko</h3>
      <p className="muted">
        Automaattinen tila suurentaa tekstit ja painikkeet 125 %:iin, kun ikkuna on hyvin leveä (yli {AUTO_ZOOM_FROM} px, esim. 2560 × 1440
        -näyttö ilman Windowsin skaalausta). Jos käytät Windowsin skaalausta, automaattinen tila ei suurenna enempää.
      </p>
      <div className="segmented" role="radiogroup" aria-label="Näkymän koko">
        {options.map((o) => (
          <button
            key={String(o.value)}
            role="radio"
            aria-checked={choice === o.value}
            className={choice === o.value ? "active" : ""}
            onClick={() => {
              setChoice(o.value);
              setZoomChoice(o.value);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="hint-text">
        {isTauri()
          ? `Nyt käytössä ${pct(now)}. Pikanäppäimet: Ctrl + suurentaa, Ctrl − pienentää ja Ctrl 0 palauttaa automaattiseen.`
          : "Selaimessa koko muutetaan selaimen omalla zoomilla (Ctrl + / Ctrl −). Asetus toimii työpöytäsovelluksessa."}
      </p>
    </section>
  );
}
