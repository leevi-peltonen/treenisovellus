import type { Segment } from "./mannequin";

export type Vec3 = [number, number, number];

/** Symmetriset nivelet: arvo annetaan vasemmalle puolelle ja peilataan oikealle. */
export type SymJoint = "shoulder" | "elbow" | "wrist" | "hip" | "knee" | "ankle";
type Sided = `${SymJoint}L` | `${SymJoint}R`;
type Central = "spine" | "chest" | "neck";

/**
 * Yksi asento. Kulmat asteina. Kaikki kentät ovat valinnaisia: puuttuva nivel
 * on lepoasennossa (0, 0, 0), ellei animaation `base` määrittele muuta.
 */
export type Pose = Partial<Record<SymJoint | Sided | Central, Vec3>> & {
  /** Lantion paikka maailmassa (m). Oletus [0, 1, 0] = suorana seisten. */
  pos?: Vec3;
  /** Koko vartalon kierto lantion ympäri. X > 0 = kallistus eteen. */
  rot?: Vec3;
  /** Kädet (otekohta) tähän pisteeseen käänteiskinematiikalla. Vasen käsi, oikea peilataan. */
  hands?: Vec3;
  handL?: Vec3;
  handR?: Vec3;
  /** Kantapäiden nosto asteina (vain kun `feet` on määritelty). */
  heel?: number;
  /** Pystysuora lisäsiirto lopuksi (hypyt). */
  lift?: number;
};

export interface Keyframe {
  /** Aika 0–1 toiston sisällä. */
  t: number;
  pose: Pose;
}

export type PropKind =
  | "barbell"
  | "dumbbells"
  | "kettlebell"
  | "bench"
  | "pullupBar"
  | "dipBars"
  | "mat";

export interface ExerciseAnimation {
  /** Yhden toiston kesto sekunteina. */
  duration: number;
  /** Kaikille avainkehyksille yhteiset arvot. */
  base?: Pose;
  keys: Keyframe[];
  /**
   * Jalkaterät naulattuina lattiaan näihin kohtiin [x, z] (vasen jalka, oikea peilataan).
   * Jalat ratkaistaan käänteiskinematiikalla lantion paikan perusteella.
   */
  feet?: { x: number; z: number; toeOut?: number; zR?: number };
  /** Siirrä koko kehoa niin, että nilkat pysyvät ensimmäisen kehyksen kohdalla. */
  pinFeet?: boolean;
  props?: PropKind[];
  /** Penkin keskikohta [x, y, z], y = penkin yläpinta. */
  bench?: Vec3;
  highlight: Segment[];
  camera?: { pos: Vec3; target: Vec3 };
}
