import type { ExerciseAnimation, Keyframe, Pose, Vec3 } from "./types";

/*
 * Venytysten animaatiot. Pidettävä venytys on yksi kierros: sisääntulo → pito → paluu.
 * `hold`-kenttä kertoo, missä kohtaa kierrosta pito on; pidon pituus tulee rutiinista.
 * Toispuoliset venytykset kirjoitetaan vasemmalle puolelle (vasen jalka/käsi venyy),
 * ja soitin peilaa oikean puolen.
 */

// --- Perusasennot ---------------------------------------------------------------

const STAND: Pose = { pos: [0, 0.995, 0], rot: [0, 0, 0], shoulder: [0, 0, 6], elbow: [-8, 0, 0] };
/** Selinmakuu: pää -Z-suuntaan, kasvot ylös. */
const SUPINE: Pose = { pos: [0, 0.11, 0], rot: [-90, 0, 0], shoulder: [0, 0, 12] };
/** Vatsamakuu: pää +Z-suuntaan. */
const PRONE: Pose = { pos: [0, 0.1, 0], rot: [90, 0, 0] };
/** Nelinkontin: polvet lonkkien alla, kädet hartioiden alla. */
const QUAD: Pose = {
  pos: [0, 0.5, 0],
  rot: [75, 0, 0],
  kneesAt: [0.1, 0.06, -0.06],
  knee: [90, 0, 0],
  ankle: [80, 0, 0],
  hands: [0.2, 0.035, 0.56],
  neck: [-15, 0, 0],
};
/** Polviseisonta: vasen polvi maassa, oikea jalka edessä. */
const HALF_KNEEL: Pose = {
  pos: [0, 0.5, 0],
  rot: [0, 0, 0],
  kneeAtL: [0.1, 0.06, -0.2],
  kneeL: [90, 0, 0],
  ankleL: [80, 0, 0],
  footAtR: [0.12, 0.08, 0.42],
  shoulder: [0, 0, 8],
  elbow: [-10, 0, 0],
};
/** Istuen lattialla, jalat suorina edessä. */
const SIT_FLOOR: Pose = { pos: [0, 0.13, 0], rot: [0, 0, 0], hip: [-90, 0, 4], ankle: [20, 0, 0], hands: [0.24, 0.04, -0.12] };
/** Kylkimakuu oikealla kyljellä, vasen kylki ylöspäin; polvet koukussa päällekkäin. */
const SIDE_LYING: Pose = {
  pos: [0, 0.2, 0],
  rot: [0, 0, 90],
  hip: [-80, 0, 0],
  knee: [90, 0, 0],
  handL: [-0.62, 0.12, 0.56],
  handR: [0.62, 0.06, 0.56],
  neck: [0, 0, -12],
};
/** Istuen tuolilla, jalkapohjat lattiassa. */
const CHAIR: Pose = { pos: [0, 0.57, -0.03], rot: [0, 0, 0], shoulder: [0, 0, 6], elbow: [-30, 0, 0] };
const CHAIR_FEET = { x: 0.13, z: 0.42 };
const CHAIR_PROP = { pos: [0, 0.46, -0.05] as Vec3 };

// --- Kamerat --------------------------------------------------------------------

const cam = (pos: Vec3, target: Vec3) => ({ pos, target });
const FLOOR_SIDE = cam([2.6, 1.3, 0.9], [0, 0.3, 0]);
const FLOOR_FRONT = cam([1.6, 1.4, 2.6], [0, 0.35, 0]);
const SIDE = cam([3.3, 1.5, 1.0], [0, 0.85, 0]);
const FRONT = cam([1.2, 1.5, 3.1], [0, 1.0, 0]);
const CHAIR_CAM = cam([2.0, 1.5, 2.4], [0, 0.85, 0]);

// --- Apufunktiot ----------------------------------------------------------------

/**
 * Pidettävä venytys: alkuasento → venytys → (pidon lopussa hieman syvempi) → alkuasento.
 * Pito on kohdassa [0.45, 0.55], joten `duration` jakautuu tasan sisääntuloon ja paluuseen.
 */
function hold(
  start: Pose,
  stretch: Pose,
  rest: Omit<ExerciseAnimation, "keys" | "duration" | "hold"> & { duration?: number; deeper?: Pose },
): ExerciseAnimation {
  const { deeper, duration = 5, ...anim } = rest;
  return {
    ...anim,
    duration,
    hold: [0.45, 0.55],
    keys: [
      { t: 0, pose: start },
      { t: 0.45, pose: stretch },
      { t: 0.55, pose: { ...stretch, ...deeper } },
      { t: 1, pose: start },
    ],
  };
}

/** Toisto: a → b (pito `pause` osuutena kierroksesta) → a. */
const rep = (a: Pose, b: Pose, pause = 0): Keyframe[] => [
  { t: 0, pose: a },
  { t: 0.5 - pause / 2, pose: b },
  ...(pause ? [{ t: 0.5 + pause / 2, pose: b }] : []),
  { t: 1, pose: a },
];

// === Lantio ja alaraajat (#58) =================================================

const lonkankoukistaja = hold(
  HALF_KNEEL,
  { ...HALF_KNEEL, pos: [0, 0.45, 0.08], rot: [-6, 0, 0], spine: [4, 0, 0], shoulderL: [-170, 0, 12], elbowL: [-5, 0, 0], chest: [0, 0, -6] },
  { props: ["mat"], highlight: ["thighs", "torsoLower"], camera: SIDE, deeper: { pos: [0, 0.43, 0.1] } },
);

const sohva = hold(
  { ...HALF_KNEEL, kneeAtL: [0.1, 0.06, -0.36], kneeL: [172, 0, 0], ankleL: [60, 0, 0], pos: [0, 0.44, -0.08], rot: [30, 0, 0], hands: [0.3, 0.03, 0.3] },
  { ...HALF_KNEEL, kneeAtL: [0.1, 0.06, -0.36], kneeL: [178, 0, 0], ankleL: [60, 0, 0], pos: [0, 0.45, -0.08], rot: [-4, 0, 0], hands: [0.15, 0.6, 0.3] },
  { props: ["mat", "wall"], wall: { pos: [0, 0, -0.42] }, highlight: ["thighs", "torsoLower"], camera: SIDE },
);

const etureisi = hold(
  { ...STAND, footAtR: [0.1, 0.08, 0], shoulderR: [0, 0, 30] },
  { ...STAND, footAtR: [0.1, 0.08, 0], hipL: [8, 0, 2], kneeL: [152, 0, 0], ankleL: [40, 0, 0], handL: [0.13, 0.86, -0.22], shoulderR: [0, 0, 45], elbowR: [-5, 0, 0] },
  { highlight: ["thighs"], camera: SIDE },
);

const SUPINE_HOOK: Pose = { ...SUPINE, feetAt: [0.13, 0.08, 0.42], ankle: [0, 0, 0] };
const pakaraSelin = hold(
  SUPINE_HOOK,
  {
    ...SUPINE,
    footAtR: [0.095, 0.5, 0.46],
    hipR: [0, 0, 0],
    footAtL: [-0.03, 0.58, 0.1],
    hipL: [0, -80, 0],
    ankleL: [0, 0, -60],
    neck: [8, 0, 0],
    handL: [-0.05, 0.42, 0.02],
    handR: [0.16, 0.42, 0.02],
  },
  { props: ["mat"], highlight: ["glutes"], camera: cam([1.8, 1.5, 1.6], [0, 0.3, 0]) },
);

const PIGEON: Pose = {
  pos: [0, 0.22, 0],
  rot: [20, 0, 0],
  spine: [-12, 0, 0],
  chest: [-8, 0, 0],
  footAtL: [-0.12, 0.07, 0.3],
  hipL: [0, 60, 0],
  ankleL: [0, 0, -70],
  footAtR: [0.12, 0.06, -0.72],
  ankleR: [180, 0, 0],
  hands: [0.26, 0.035, 0.22],
};
// Alkuasento nelinkontin, mutta jalkaterät naulattuina, jotta siirtymä kyyhkyyn on sujuva.
const QUAD_FEET: Pose = { ...QUAD, kneesAt: undefined, feetAt: [0.1, 0.07, -0.5], ankle: [165, 0, 0] };
const kyyhky = hold(QUAD_FEET, PIGEON, {
  props: ["mat"],
  highlight: ["glutes"],
  camera: FLOOR_FRONT,
  deeper: { rot: [34, 0, 0], spine: [2, 0, 0], hands: [0.26, 0.035, 0.38] },
  duration: 6,
});

const takareisi = hold(
  { ...SUPINE, hipL: [-30, 0, 2], kneeL: [40, 0, 0], hands: [0.14, 0.45, -0.1] },
  { ...SUPINE, hipL: [-82, 0, 2], ankleL: [-10, 0, 0], hands: [0.12, 0.55, -0.12] },
  { props: ["mat", "band"], bandEnds: [["handL", "footL"], ["handR", "footL"]], highlight: ["thighs"], camera: FLOOR_SIDE, deeper: { hipL: [-88, 0, 2] } },
);

const perhonen = hold(
  { ...SIT_FLOOR, hip: [-80, 0, 10], knee: [20, 0, 0] },
  { ...SIT_FLOOR, feetAt: [0.05, 0.08, 0.38], hip: [0, 70, 0], ankle: [0, 0, -70], hands: [0.07, 0.09, 0.36], spine: [10, 0, 0], neck: [10, 0, 0] },
  { props: ["mat"], highlight: ["thighs"], camera: FLOOR_FRONT, deeper: { spine: [22, 0, 0], chest: [8, 0, 0] } },
);

const pohje = hold(
  { pos: [0, 0.99, -0.05], rot: [6, 0, 0], hands: [0.22, 1.35, 0.45] },
  { pos: [0, 0.96, 0.06], rot: [14, 0, 0], hands: [0.22, 1.35, 0.45] },
  {
    feet: { x: 0.11, z: -0.38, zR: 0.18 },
    props: ["wall"],
    wall: { pos: [0, 0, 0.55], rotY: 180 },
    highlight: ["shins"],
    camera: cam([3.0, 1.5, -0.6], [0, 0.85, 0.05]),
  },
);

const CHILD: Pose = {
  pos: [0, 0.27, -0.3],
  rot: [100, 0, 0],
  kneesAt: [0.12, 0.06, 0.02],
  knee: [90, 0, 0],
  ankle: [80, 0, 0],
  spine: [8, 0, 0],
  chest: [5, 0, 0],
  neck: [10, 0, 0],
  hands: [0.2, 0.035, 0.85],
};
const lapsenAsento = hold({ ...QUAD, kneesAt: [0.12, 0.06, 0.02], hands: [0.2, 0.035, 0.72] }, CHILD, {
  props: ["mat"],
  highlight: ["back", "torsoLower"],
  camera: FLOOR_SIDE,
});

const kissaLehma: ExerciseAnimation = {
  duration: 5,
  base: QUAD,
  keys: [
    { t: 0, pose: {} },
    { t: 0.25, pose: { spine: [18, 0, 0], chest: [14, 0, 0], neck: [25, 0, 0], pos: [0, 0.52, 0] } },
    { t: 0.5, pose: {} },
    { t: 0.75, pose: { spine: [-14, 0, 0], chest: [-12, 0, 0], neck: [-30, 0, 0], rot: [78, 0, 0] } },
    { t: 1, pose: {} },
  ],
  props: ["mat"],
  highlight: ["back", "abs"],
  camera: FLOOR_SIDE,
};

const kyykkypito = hold(
  { pos: [0, 0.99, 0], rot: [0, 0, 0], hands: [0.06, 1.2, 0.22] },
  { pos: [0, 0.42, -0.1], rot: [20, 0, 0], spine: [-6, 0, 0], neck: [-18, 0, 0], hands: [0.06, 0.86, 0.24] },
  { feet: { x: 0.19, z: 0, toeOut: 25 }, props: ["kettlebell"], highlight: ["thighs", "glutes", "torsoLower"], camera: cam([2.3, 1.2, 2.3], [0, 0.6, 0]) },
);

const lantionKallistus: ExerciseAnimation = {
  duration: 5,
  feet: { x: 0.13, z: 0.42 },
  base: { ...SUPINE, shoulder: [0, 0, 14] },
  keys: rep({ rot: [-90, 0, 0] }, { rot: [-99, 0, 0], spine: [8, 0, 0], pos: [0, 0.11, 0.01] }, 0.3),
  props: ["mat"],
  highlight: ["abs", "glutes"],
  camera: FLOOR_SIDE,
};

const TABLETOP: Pose = { ...SUPINE, hip: [-90, 0, 4], knee: [90, 0, 0], shoulder: [-90, 0, 4], elbow: [0, 0, 0] };
const kuollutOtokka: ExerciseAnimation = {
  duration: 5,
  base: TABLETOP,
  keys: [
    { t: 0, pose: {} },
    { t: 0.25, pose: { shoulderL: [-170, 0, 6], hipR: [-15, 0, 4], kneeR: [5, 0, 0] } },
    { t: 0.5, pose: {} },
    { t: 0.75, pose: { shoulderR: [-170, 0, 6], hipL: [-15, 0, 4], kneeL: [5, 0, 0] } },
    { t: 1, pose: {} },
  ],
  props: ["mat"],
  highlight: ["abs"],
  camera: FLOOR_SIDE,
};

const pakaranostoPito: ExerciseAnimation = {
  duration: 6,
  feet: { x: 0.13, z: 0.42 },
  base: { shoulder: [0, 0, 12], neck: [10, 0, 0] },
  keys: rep(
    { pos: [0, 0.11, 0], rot: [-90, 0, 0] },
    { pos: [0, 0.4, -0.08], rot: [-121, 0, 0], neck: [35, 0, 0], shoulder: [30, 0, 12] },
    0.4,
  ),
  props: ["mat"],
  highlight: ["glutes"],
  camera: FLOOR_SIDE,
};

const jalanHeilautus: ExerciseAnimation = {
  duration: 2,
  base: { ...STAND, footAtR: [0.1, 0.08, 0], shoulderR: [0, 0, 40] },
  keys: [
    { t: 0, pose: { hipL: [0, 0, 3] } },
    { t: 0.3, pose: { hipL: [-55, 0, 3], kneeL: [8, 0, 0] } },
    { t: 0.75, pose: { hipL: [25, 0, 3], kneeL: [10, 0, 0] } },
    { t: 1, pose: { hipL: [0, 0, 3] } },
  ],
  highlight: ["thighs", "glutes"],
  camera: SIDE,
};

// === Istumatyö ja ylävartalo (#59) =============================================

const rintaOviaukossa = hold(
  { pos: [0, 0.99, 0.12], rot: [0, 0, 0], hands: [0.44, 1.5, 0.0], shoulder: [0, 70, 0] },
  { pos: [0, 0.97, 0.3], rot: [6, 0, 0], hands: [0.44, 1.5, 0.0], shoulder: [0, 70, 0], neck: [-4, 0, 0] },
  {
    feet: { x: 0.12, z: 0.18, zR: 0.45 },
    props: ["wall"],
    wall: { pos: [0, 0, 0.02], door: true },
    highlight: ["chestFront", "shoulders"],
    camera: cam([1.9, 1.9, 2.6], [0, 1.15, 0.2]),
  },
);

const rintarankaTuoli = hold(
  { ...CHAIR, hands: [0.1, 1.48, -0.08] },
  { ...CHAIR, spine: [-10, 0, 0], chest: [-26, 0, 0], neck: [-12, 0, 0], hands: [0.1, 1.38, -0.26] },
  { feet: CHAIR_FEET, props: ["chair"], chair: CHAIR_PROP, highlight: ["back", "chestFront"], camera: cam([2.6, 1.4, 1.2], [0, 0.95, 0]) },
);

const avautuvaKirja: ExerciseAnimation = {
  duration: 6,
  base: SIDE_LYING,
  keys: rep({}, { handL: [-0.6, 0.14, -0.56], chest: [0, -35, 0], spine: [0, -15, 0], neck: [0, -40, -12] }, 0.15),
  props: ["mat"],
  highlight: ["back", "chestFront"],
  camera: cam([0.6, 1.9, 2.2], [0, 0.2, 0]),
};

const kiertoTuolilla: ExerciseAnimation = {
  duration: 6,
  feet: CHAIR_FEET,
  base: { ...CHAIR, hands: [-0.12, 1.25, 0.12] },
  keys: [
    { t: 0, pose: {} },
    { t: 0.25, pose: { spine: [0, 22, 0], chest: [0, 22, 0], neck: [0, 15, 0] } },
    { t: 0.5, pose: {} },
    { t: 0.75, pose: { spine: [0, -22, 0], chest: [0, -22, 0], neck: [0, -15, 0] } },
    { t: 1, pose: {} },
  ],
  props: ["chair"],
  chair: CHAIR_PROP,
  highlight: ["back", "abs"],
  camera: CHAIR_CAM,
};

const niska = hold(
  { ...CHAIR, handR: [0.22, 0.62, 0.15] },
  { ...CHAIR, neck: [0, 0, 32], handR: [0.04, 1.42, 0.03], shoulderL: [0, 0, 4], elbowL: [0, 0, 0] },
  { feet: CHAIR_FEET, props: ["chair"], chair: CHAIR_PROP, highlight: ["head", "shoulders"], camera: cam([0.9, 1.4, 2.4], [0, 1.15, 0]) },
);

const leuanVeto: ExerciseAnimation = {
  duration: 4,
  feet: CHAIR_FEET,
  base: { ...CHAIR, elbow: [-60, 0, 0], shoulder: [-20, 0, 6] },
  keys: rep({ neck: [-4, 0, 0] }, { neck: [12, 0, 0], chest: [-4, 0, 0] }, 0.3),
  props: ["chair"],
  chair: CHAIR_PROP,
  highlight: ["head"],
  camera: cam([2.4, 1.4, 0.9], [0, 1.15, 0]),
};

const seinaenkeli: ExerciseAnimation = {
  duration: 4,
  feet: { x: 0.12, z: 0.12 },
  base: { pos: [0, 0.97, -0.07], rot: [0, 0, 0] },
  keys: rep({ hands: [0.42, 1.48, -0.12] }, { hands: [0.26, 2.02, -0.12] }),
  props: ["wall"],
  wall: { pos: [0, 0, -0.2] },
  highlight: ["shoulders", "back"],
  camera: FRONT,
};

const lapivienti: ExerciseAnimation = {
  duration: 4,
  feet: { x: 0.12, z: 0 },
  base: { ...STAND, elbow: [0, 0, 0] },
  keys: [
    { t: 0, pose: { shoulder: [-8, 0, 32] } },
    { t: 0.25, pose: { shoulder: [-100, 0, 38] } },
    { t: 0.5, pose: { shoulder: [-205, 0, 42] } },
    { t: 0.75, pose: { shoulder: [-100, 0, 38] } },
    { t: 1, pose: { shoulder: [-8, 0, 32] } },
  ],
  props: ["band"],
  highlight: ["shoulders", "chestFront"],
  camera: cam([2.6, 1.6, 2.0], [0, 1.2, 0]),
};

const ulosveto: ExerciseAnimation = {
  duration: 3,
  feet: { x: 0.12, z: 0 },
  base: { ...STAND, elbow: [0, 0, 0] },
  keys: rep({ shoulder: [-90, 0, 8] }, { shoulder: [-90, 0, 82] }, 0.15),
  props: ["band"],
  highlight: ["back", "shoulders"],
  camera: cam([1.0, 1.8, 2.9], [0, 1.25, 0]),
};

const ranne = hold(
  { ...STAND, shoulderL: [-20, 0, 6] },
  { ...STAND, shoulderL: [-90, 0, 6], elbowL: [0, 0, 0], wristL: [-70, 0, 0], handR: [0.12, 1.5, 0.62] },
  { feet: { x: 0.12, z: 0 }, highlight: ["forearms"], camera: cam([2.4, 1.5, 1.8], [0, 1.2, 0.2]) },
);

const kylki = hold(
  { ...STAND },
  { ...STAND, shoulderL: [-175, 0, 20], elbowL: [-15, 0, 0], spine: [0, 0, 12], chest: [0, 0, 14], pos: [0.03, 0.99, 0] },
  { feet: { x: 0.14, z: 0 }, highlight: ["abs", "back"], camera: FRONT, deeper: { spine: [0, 0, 15], chest: [0, 0, 18] } },
);

const pakaraTuoli = hold(
  { ...CHAIR },
  {
    ...CHAIR,
    footAtR: [0.13, 0.08, 0.42],
    hipL: [-95, 55, 35],
    kneeL: [100, 0, 0],
    rot: [22, 0, 0],
    neck: [-15, 0, 0],
    hands: [0.12, 0.62, 0.3],
  },
  { props: ["chair"], chair: CHAIR_PROP, highlight: ["glutes"], camera: CHAIR_CAM },
);

const lonkankoukistajaSeisten = hold(
  { pos: [0, 0.96, 0.0], rot: [0, 0, 0], shoulder: [0, 0, 6], elbow: [-10, 0, 0] },
  { pos: [0, 0.86, 0.1], rot: [-6, 0, 0], spine: [5, 0, 0], shoulderL: [-170, 0, 12], elbowL: [-5, 0, 0] },
  { feet: { x: 0.11, z: -0.42, zR: 0.38 }, highlight: ["thighs", "torsoLower"], camera: SIDE },
);

const kasienPyoritys: ExerciseAnimation = {
  duration: 2.4,
  feet: { x: 0.14, z: 0 },
  base: { ...STAND, elbow: [0, 0, 0] },
  keys: [
    { t: 0, pose: { shoulder: [0, 0, 90] } },
    { t: 0.25, pose: { shoulder: [-25, 0, 90] } },
    { t: 0.5, pose: { shoulder: [0, 0, 110] } },
    { t: 0.75, pose: { shoulder: [25, 0, 90] } },
    { t: 1, pose: { shoulder: [0, 0, 90] } },
  ],
  highlight: ["shoulders"],
  camera: FRONT,
};

// === Liikkuvuustestit (#64) ====================================================

const thomas = hold(
  { pos: [0, 0.57, 0.12], rot: [0, 0, 0], hip: [-90, 0, 4], knee: [90, 0, 0], hands: [0.25, 0.5, 0.05] },
  { pos: [0, 0.55, 0.12], rot: [-90, 0, 0], hipR: [-125, 0, 4], kneeR: [135, 0, 0], hipL: [8, 0, 4], kneeL: [85, 0, 0], neck: [12, 0, 0], hands: [-0.06, 0.95, 0.15] },
  { props: ["bench"], bench: [0, 0.44, -0.4], highlight: ["thighs", "torsoLower"], camera: cam([2.6, 1.3, 1.1], [0, 0.55, -0.1]) },
);

const testiSeina = hold(
  { pos: [0, 0.99, -0.03], rot: [0, 0, 0], shoulder: [0, 0, 6], elbow: [-8, 0, 0] },
  { pos: [0, 0.99, -0.03], rot: [5, 0, 0], spine: [-6, 0, 0], handL: [0.02, 1.0, -0.17], shoulderR: [0, 0, 6] },
  { feet: { x: 0.11, z: 0.02 }, props: ["wall"], wall: { pos: [0, 0, -0.2] }, highlight: ["torsoLower", "back"], camera: cam([2.8, 1.4, 1.4], [0, 0.95, -0.1]) },
);

const testiJalanNosto = hold(
  { ...SUPINE },
  { ...SUPINE, hipL: [-75, 0, 2], ankleL: [-10, 0, 0] },
  { props: ["mat"], highlight: ["thighs"], camera: FLOOR_SIDE },
);

const testiKadetYlos = hold(
  { pos: [0, 0.97, -0.05], rot: [0, 0, 0], shoulder: [0, 0, 6], elbow: [0, 0, 0] },
  { pos: [0, 0.97, -0.05], rot: [0, 0, 0], shoulder: [-172, 0, 10], elbow: [0, 0, 0] },
  { feet: { x: 0.11, z: 0.08 }, props: ["wall"], wall: { pos: [0, 0, -0.2] }, highlight: ["shoulders", "back"], camera: cam([2.8, 1.6, 1.6], [0, 1.2, -0.1]) },
);

const testiNiska: ExerciseAnimation = {
  duration: 7,
  feet: CHAIR_FEET,
  base: CHAIR,
  keys: [
    { t: 0, pose: {} },
    { t: 0.15, pose: { neck: [12, 0, 0] } },
    { t: 0.3, pose: {} },
    { t: 0.5, pose: { neck: [0, 70, 0] } },
    { t: 0.6, pose: {} },
    { t: 0.8, pose: { neck: [0, -70, 0] } },
    { t: 1, pose: {} },
  ],
  props: ["chair"],
  chair: CHAIR_PROP,
  highlight: ["head"],
  camera: cam([1.2, 1.5, 2.4], [0, 1.15, 0]),
};

/** Venytysten animaatiot slugin mukaan. Avaimet eivät törmää liikkeiden animaatioihin. */
export const STRETCH_ANIMATIONS: Record<string, ExerciseAnimation> = {
  "lonkankoukistajan-venytys": lonkankoukistaja,
  sohvavenytys: sohva,
  "etureiden-venytys-seisten": etureisi,
  "pakaravenytys-selinmakuulla": pakaraSelin,
  kyyhkyasento: kyyhky,
  "takareiden-venytys-kuminauhalla": takareisi,
  perhosvenytys: perhonen,
  "pohjevenytys-seinaa-vasten": pohje,
  "lapsen-asento": lapsenAsento,
  "kissa-lehma": kissaLehma,
  "syva-kyykkypito": kyykkypito,
  "lantion-taaksekallistus": lantionKallistus,
  "kuollut-otokka": kuollutOtokka,
  "pakaranosto-pito": pakaranostoPito,
  "jalan-heilautus": jalanHeilautus,
  "rintalihasvenytys-oviaukossa": rintaOviaukossa,
  "rintarangan-ojennus-tuolilla": rintarankaTuoli,
  "avautuva-kirja": avautuvaKirja,
  "rintarangan-kierto-tuolilla": kiertoTuolilla,
  "niskan-sivuvenytys": niska,
  "leuan-sisaanveto": leuanVeto,
  seinaenkeli,
  "olkapaiden-lapivienti": lapivienti,
  "kuminauhan-ulosveto": ulosveto,
  "ranteiden-venytys": ranne,
  "kylkivenytys-seisten": kylki,
  "pakaravenytys-tuolilla": pakaraTuoli,
  "lonkankoukistajan-venytys-seisten": lonkankoukistajaSeisten,
  "kasien-pyoritys": kasienPyoritys,
  "testi-thomas": thomas,
  "testi-seina": testiSeina,
  "testi-jalan-nosto": testiJalanNosto,
  "testi-kadet-ylos": testiKadetYlos,
  "testi-niska": testiNiska,
};

/** Perusasennot uusien venytysten ja liikkuvuustestien pohjaksi. */
export const BASE_POSES = { STAND, SUPINE, PRONE, QUAD, HALF_KNEEL, SIT_FLOOR, SIDE_LYING, CHAIR } as const;
