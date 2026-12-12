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
  /**
   * Kädet (otekohta) tähän pisteeseen käänteiskinematiikalla. Vasen käsi, oikea peilataan.
   * Olkapään Y-kulma kääntää silloin kyynärpäätä olkapää–käsi-akselin ympäri.
   */
  hands?: Vec3;
  handL?: Vec3;
  handR?: Vec3;
  /** Kantapäiden nosto asteina (vain kun `feet` on määritelty). */
  heel?: number;
  /** Pystysuora lisäsiirto lopuksi (hypyt). */
  lift?: number;
  /**
   * Jalkaterä (nilkka) tähän pisteeseen käänteiskinematiikalla. Vasen, oikea peilataan kuten
   * `handR`. Kun jalka on naulattu, `ankle`-kulmat ovat jalkaterän asento maailmassa
   * (0, 0, 0 = jalkapohja lattiaa vasten, varpaat +Z). Lonkan Y-kulma kääntää polvea
   * lonkka–jalkaterä-akselin ympäri (esim. polvet ulos perhosvenytyksessä).
   */
  feetAt?: Vec3;
  footAtL?: Vec3;
  footAtR?: Vec3;
  /**
   * Polvi tähän pisteeseen: reisi käännetään osoittamaan pistettä ja lonkan Y-kulma kiertää
   * reittä pituusakselinsa ympäri. Naulatun polven `knee`-kulma on säären suunta maailmassa
   * (0 = suoraan alas, 90 = vaakasuoraan taakse), jotta sääri pysyy lattialla.
   */
  kneesAt?: Vec3;
  kneeAtL?: Vec3;
  kneeAtR?: Vec3;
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
  | "mat"
  | "chair"
  | "wall"
  | "band";

/** Kuminauhan pää: käsi tai jalkaterä. */
export type BandEnd = "handL" | "handR" | "footL" | "footR";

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
  feet?: {
    x: number;
    z: number;
    toeOut?: number;
    zR?: number;
    /** Oikean (takimmaisen) jalan korkeus, esim. jalka penkillä (m). */
    yR?: number;
    /** Oikean jalkaterän kallistus asteina (varpaat alas penkillä). */
    pitchR?: number;
  };
  /** Siirrä koko kehoa niin, että nilkat pysyvät ensimmäisen kehyksen kohdalla. */
  pinFeet?: boolean;
  props?: PropKind[];
  /** Kuminauha (#44): kiinnityspisteestä [x, y, z] (esim. ovenkarmi) tai jalkojen alta molempiin käsiin. */
  band?: { anchor: Vec3 | "feet" };
  /** Penkin keskikohta [x, y, z], y = penkin yläpinta. */
  bench?: Vec3;
  highlight: Segment[];
  camera?: { pos: Vec3; target: Vec3 };
  /** Tuolin istuinosan keskikohta [x, y, z] (y = istuimen korkeus); selkänoja on -Z-puolella. */
  chair?: { pos: Vec3; rotY?: number };
  /** Seinän etupinnan keskikohta lattiassa; seinä on kohtisuorassa Z-akselia vastaan. `door` = oviaukko keskellä. */
  wall?: { pos: Vec3; rotY?: number; door?: boolean };
  /** Kuminauhan osat: kukin pari on yksi suora nauhan pätkä. Oletus käsien välissä. */
  bandEnds?: [BandEnd, BandEnd][];
  /**
   * Pidettävä venytys: toiston kohdat [alku, loppu] (0–1), joiden välissä hahmo pysyy asennossa.
   * Pidon pituus tulee soittimelta (rutiini), ei animaatiosta: `duration` on sisääntulon ja paluun
   * kesto ilman pitoa.
   */
  hold?: [number, number];
  /** Hengitysliike pidon aikana: nivelkulmien lisäys sisäänhengityksen huipulla. */
  breathe?: Pose;
}
