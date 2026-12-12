import type { Vec3 } from "./types";

/** Kameran paikka ja katsepiste maailmassa. */
export interface CameraPose {
  pos: Vec3;
  target: Vec3;
}

/** Valmiit kuvakulmat hahmoon nähden. */
export type CameraView = "front" | "side" | "back";

/** Kuvakulmat painikkeiden järjestyksessä suomenkielisine nimineen. */
export const CAMERA_VIEWS: readonly { view: CameraView; label: string }[] = [
  { view: "front", label: "Edestä" },
  { view: "side", label: "Sivulta" },
  { view: "back", label: "Takaa" },
];

// Hahmo katsoo +Z-suuntaan ja sen vasen puoli on +X (ks. mannequin.ts).
const DIRECTIONS: Record<CameraView, [number, number]> = {
  front: [0, 1],
  side: [1, 0],
  back: [0, -1],
};

/**
 * Kameran paikka valmiiseen kuvakulmaan. Katsepiste, korkeus ja etäisyys otetaan
 * liikkeen omasta kamerasta, jotta rajaus pysyy liikkeelle sopivana; vain suunta vaihtuu.
 */
export function viewCamera(view: CameraView, base: CameraPose): CameraPose {
  const [tx, ty, tz] = base.target;
  const [px, py, pz] = base.pos;
  const distance = Math.hypot(px - tx, pz - tz);
  const [dx, dz] = DIRECTIONS[view];
  return { pos: [tx + dx * distance, py, tz + dz * distance], target: [tx, ty, tz] };
}
