import { useEffect, useState } from "react";
import { say, setVoiceEnabled, setVoiceVolume, voiceEnabled, voicesReady, voiceVolume } from "../../voice";

/** Ääniohjaus (#88): päälle/pois, äänenvoimakkuus ja tieto suomenkielisestä äänestä. */
export default function VoiceSettings() {
  const [on, setOn] = useState(voiceEnabled);
  const [volume, setVolume] = useState(voiceVolume);
  // undefined = haetaan, null = suomenkielistä ääntä ei ole
  const [voice, setVoice] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    voicesReady().then((v) => setVoice(v ? v.name : null));
  }, []);

  return (
    <section className="settings-section">
      <h3>Ääniohjaus</h3>
      <p className="muted">
        Treenitilassa sovellus kertoo liikkeen, sarjan, toistot ja painon sekä levon lopun. Ohjatussa venyttelyssä se kertoo venytyksen nimen,
        puolen vaihdon ja lopun. Näyttöä ei tarvitse katsoa kesken sarjan.
      </p>
      <label className="check-row">
        <input
          type="checkbox"
          checked={on}
          disabled={voice === null}
          onChange={(e) => {
            setOn(e.target.checked);
            setVoiceEnabled(e.target.checked);
          }}
        />{" "}
        Ääniohjaus päällä
      </label>
      <div className="row" style={{ marginTop: "0.4rem" }}>
        <label>
          Äänenvoimakkuus{" "}
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={volume}
            onChange={(e) => {
              setVolume(Number(e.target.value));
              setVoiceVolume(Number(e.target.value));
            }}
          />
        </label>
        <button className="btn" disabled={!on || !voice} onClick={() => say("Sarja 1 kolmesta. 10 toistoa, 12,5 kiloa.", true)}>
          Kokeile
        </button>
      </div>
      <p className="hint-text">
        {voice === undefined
          ? "Haetaan ääniä…"
          : voice
            ? `Ääni: ${voice}.`
            : "Koneessa ei ole suomenkielistä puheääntä, joten sovellus käyttää pelkkiä äänimerkkejä. Windowsissa äänen saa lisättyä: Asetukset → Aika ja kieli → Puhe → Lisää ääniä → suomi."}
      </p>
    </section>
  );
}
