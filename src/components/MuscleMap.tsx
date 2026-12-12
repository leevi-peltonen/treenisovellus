import { useEffect, useRef, useState } from "react";
import { MuscleScene } from "../anim/muscleScene";
import type { Segment } from "../anim/mannequin";
import { BALANCE_LABEL, REGIONS, balanceOf, type Balance, type Region } from "../training/muscles";
import { fmtNum } from "../training/format";

/** Yksi vihreä sävy vaaleasta tummaan: mitä enemmän sarjoja, sitä tummempi. */
const BALANCE_COLOR: Record<Balance, number> = {
  ei: 0xc9ced5,
  vahan: 0xa8d5bb,
  sopivasti: 0x2f7d5b,
  paljon: 0x15402c,
};
const css = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;

/** Kehonosa -> lihasalueet, joiden keskiarvo värittää sen. */
const SEGMENT_REGIONS: Partial<Record<Segment, Region[]>> = {
  chestFront: ["Rinta"],
  back: ["Selkä"],
  shoulders: ["Olkapäät"],
  upperArms: ["Hauikset", "Ojentajat"],
  abs: ["Vatsa"],
  glutes: ["Pakarat"],
  thighs: ["Etureidet", "Takareidet"],
  shins: ["Pohkeet"],
};

/** Lihaskartta: 3D-hahmo väritettynä viikon sarjojen mukaan ja sama lukuina listassa (#48). */
export default function MuscleMap({ sets, range }: { sets: Map<Region, number>; range: [number, number] }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<MuscleScene | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [side, setSide] = useState<"edesta" | "takaa">("edesta");

  useEffect(() => {
    if (!hostRef.current) return;
    try {
      sceneRef.current = new MuscleScene(hostRef.current);
    } catch (e) {
      setError("3D-näkymää ei voitu käynnistää (WebGL ei käytettävissä).");
      console.error(e);
    }
    return () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const colors: Partial<Record<Segment, number>> = {};
    for (const [seg, regions] of Object.entries(SEGMENT_REGIONS) as [Segment, Region[]][]) {
      const avg = regions.reduce((a, r) => a + (sets.get(r) ?? 0), 0) / regions.length;
      colors[seg] = BALANCE_COLOR[balanceOf(Math.round(avg), range)];
    }
    sceneRef.current?.setColors(colors, 0xe2e5e9);
  }, [sets, range]);

  useEffect(() => {
    sceneRef.current?.setSide(side);
  }, [side]);

  return (
    <div className="muscle-map">
      <div className="muscle-figure">
        <div className="muscle-canvas" ref={hostRef}>
          {error && <p className="viewer-error">{error}</p>}
        </div>
        <div className="segmented" role="group" aria-label="Puoli">
          <button className={side === "edesta" ? "active" : ""} onClick={() => setSide("edesta")}>
            Edestä
          </button>
          <button className={side === "takaa" ? "active" : ""} onClick={() => setSide("takaa")}>
            Takaa
          </button>
        </div>
      </div>
      <div className="muscle-list">
        <table className="plan">
          <thead>
            <tr>
              <th>Lihasryhmä</th>
              <th className="num">Sarjat</th>
              <th>Tila</th>
            </tr>
          </thead>
          <tbody>
            {REGIONS.map((r) => {
              const n = sets.get(r) ?? 0;
              const b = balanceOf(Math.round(n), range);
              return (
                <tr key={r}>
                  <td>{r}</td>
                  <td className="num">{fmtNum(Math.round(n * 2) / 2)}</td>
                  <td>
                    <span className={`balance balance-${b}`}>
                      <i className="swatch" style={{ background: css(BALANCE_COLOR[b]) }} aria-hidden />
                      {b === "paljon" ? "▲ " : b === "vahan" ? "▼ " : ""}
                      {BALANCE_LABEL[b]}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="muted small">
          Suositus {range[0]}–{range[1]} kovaa sarjaa viikossa lihasryhmää kohden. Avustava lihas saa puolikkaan sarjan
          (esim. penkkipunnerrus: rinta 1, ojentajat ½).
        </p>
      </div>
    </div>
  );
}
