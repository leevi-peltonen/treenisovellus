import type { ExerciseAnimation, Pose, Vec3 } from "./types";
import { BASE_POSES, STRETCH_ANIMATIONS } from "./stretchAnimations";

/*
 * Liikkeiden animaatiot. Jokainen animaatio on yksi toisto, joka alkaa ja päättyy
 * samaan asentoon. Kulmien merkit: ks. mannequin.ts. Vasemman puolen arvot peilataan
 * oikealle automaattisesti.
 */

const STAND: Pose = { pos: [0, 0.995, 0], rot: [0, 0, 0] };
const ARMS_DOWN: Pose = { shoulder: [0, 0, 6], elbow: [-8, 0, 0] };
const FEET = { x: 0.12, z: 0 };

const SIDE_CAM = { pos: [2.6, 1.1, 0.6] as [number, number, number], target: [0, 0.35, -0.2] as [number, number, number] };
const FLOOR_CAM = { pos: [2.1, 1.3, 1.6] as [number, number, number], target: [0, 0.3, -0.3] as [number, number, number] };

/** Toisto: a → b → a. */
const rep = (a: Pose, b: Pose, hold = 0): ExerciseAnimation["keys"] => [
  { t: 0, pose: a },
  { t: 0.5 - hold / 2, pose: b },
  ...(hold ? [{ t: 0.5 + hold / 2, pose: b }] : []),
  { t: 1, pose: a },
];

// --- Jalat --------------------------------------------------------------------

const squatBottom: Pose = { pos: [0, 0.56, -0.2], rot: [38, 0, 0], spine: [5, 0, 0], neck: [-35, 0, 0] };

const kyykky: ExerciseAnimation = {
  duration: 3,
  feet: { x: 0.16, z: 0, toeOut: 15 },
  keys: rep(
    { ...STAND, ...ARMS_DOWN },
    { ...squatBottom, shoulder: [-130, 0, 10], elbow: [0, 0, 0] },
  ),
  highlight: ["thighs", "glutes"],
};

const takakyykky: ExerciseAnimation = {
  duration: 3.2,
  feet: { x: 0.17, z: 0, toeOut: 15 },
  // Tanko yläselän päällä: kädet seuraavat hartioita
  keys: rep(
    { ...STAND, hands: [0.3, 1.6, -0.08] },
    { ...squatBottom, pos: [0, 0.58, -0.22], rot: [42, 0, 0], hands: [0.3, 1.06, 0.16] },
  ),
  props: ["barbell"],
  highlight: ["thighs", "glutes"],
};

const sumokyykky: ExerciseAnimation = {
  duration: 3,
  feet: { x: 0.3, z: 0, toeOut: 35 },
  base: { elbow: [-5, 0, 0] },
  keys: rep(
    { ...STAND, shoulder: [0, 0, -15] },
    { pos: [0, 0.6, -0.08], rot: [22, 0, 0], neck: [-20, 0, 0], shoulder: [-22, 0, -15] },
  ),
  props: ["kettlebell"],
  highlight: ["thighs", "glutes"],
};

const deadliftBottom: Pose = {
  pos: [0, 0.58, -0.36],
  rot: [62, 0, 0],
  spine: [5, 0, 0],
  neck: [-40, 0, 0],
  // Tanko lattialla: levyjen säde on 0,2 m.
  hands: [0.24, 0.21, 0.06],
};
const deadliftTop: Pose = { ...STAND, spine: [0, 0, 0], neck: [0, 0, 0], hands: [0.23, 0.95, 0.07] };
const maastaveto: ExerciseAnimation = {
  duration: 3.5,
  feet: FEET,
  keys: rep(deadliftBottom, deadliftTop, 0.1),
  props: ["barbell"],
  highlight: ["back", "glutes", "thighs"],
};

const romanialainen: ExerciseAnimation = {
  duration: 3.5,
  feet: FEET,
  keys: rep(deadliftTop, {
    pos: [0, 0.93, -0.2],
    rot: [72, 0, 0],
    spine: [5, 0, 0],
    neck: [-40, 0, 0],
    hands: [0.22, 0.47, 0.2],
  }),
  props: ["barbell"],
  highlight: ["glutes", "thighs", "back"],
};

const askelkyykky: ExerciseAnimation = {
  duration: 3,
  feet: { x: 0.11, z: 0.38, zR: -0.38 },
  base: ARMS_DOWN,
  keys: rep(
    { pos: [0, 0.9, -0.02], rot: [3, 0, 0] },
    { pos: [0, 0.5, -0.04], rot: [6, 0, 0] },
  ),
  props: ["dumbbells"],
  highlight: ["thighs", "glutes"],
};

const pakaranosto: ExerciseAnimation = {
  duration: 2.6,
  feet: { x: 0.13, z: 0.42 },
  base: { shoulder: [0, 0, 12], neck: [10, 0, 0] },
  keys: rep(
    { pos: [0, 0.11, 0], rot: [-90, 0, 0] },
    { pos: [0, 0.4, -0.08], rot: [-121, 0, 0], neck: [35, 0, 0], shoulder: [30, 0, 12] },
    0.12,
  ),
  props: ["mat"],
  highlight: ["glutes"],
  camera: SIDE_CAM,
};

const pohjenousu: ExerciseAnimation = {
  duration: 2,
  feet: FEET,
  base: ARMS_DOWN,
  keys: rep({ ...STAND, heel: 0 }, { pos: [0, 1.09, -0.03], heel: 35 }, 0.1),
  props: ["dumbbells"],
  highlight: ["shins"],
  camera: { pos: [2.2, 1.1, 2.2], target: [0, 0.75, 0] },
};

// --- Rinta --------------------------------------------------------------------

const BENCH_BODY: Pose = { pos: [0, 0.53, 0], rot: [-90, 0, 0], neck: [5, 0, 0] };
const BENCH_CAM = { pos: [2.1, 1.5, 1.3] as [number, number, number], target: [0, 0.6, -0.3] as [number, number, number] };

const penkkipunnerrus: ExerciseAnimation = {
  duration: 3,
  feet: { x: 0.25, z: 0.45 },
  base: BENCH_BODY,
  keys: rep({ hands: [0.42, 1.1, -0.55] }, { hands: [0.42, 0.66, -0.44] }),
  props: ["bench", "barbell"],
  bench: [0, 0.44, -0.35],
  highlight: ["chestFront", "upperArms", "shoulders"],
  camera: BENCH_CAM,
};

const kasipainopenkki: ExerciseAnimation = {
  ...penkkipunnerrus,
  keys: rep({ hands: [0.2, 1.1, -0.55] }, { hands: [0.36, 0.64, -0.46] }),
  props: ["bench", "dumbbells"],
};

// Varpaat lattialla, kantapäät ylhäällä: vartalon kulma ja nilkka valittu niin, ettei jalkaterä mene lattian läpi.
const PLANK_HIGH: Pose = {
  pos: [0, 0.42, -0.545],
  rot: [76, 0, 0],
  neck: [-10, 0, 0],
  hip: [0, 0, 3],
  ankle: [-20, 0, 0],
  hands: [0.24, 0.04, 0.02],
};

const punnerrus: ExerciseAnimation = {
  duration: 2.2,
  pinFeet: true,
  keys: rep(PLANK_HIGH, { ...PLANK_HIGH, rot: [86, 0, 0] }),
  props: ["mat"],
  highlight: ["chestFront", "upperArms", "shoulders"],
  camera: { pos: [2.5, 1.0, 0.2], target: [0, 0.3, -0.5] },
};

const dipit: ExerciseAnimation = {
  duration: 2.6,
  base: { hip: [-10, 0, 0], knee: [80, 0, 0], ankle: [-20, 0, 0], hands: [0.24, 1.17, 0.05] },
  keys: rep(
    { pos: [0, 1.22, -0.05], rot: [10, 0, 0] },
    { pos: [0, 0.92, -0.1], rot: [25, 0, 0], neck: [-10, 0, 0] },
  ),
  props: ["dipBars"],
  highlight: ["chestFront", "upperArms"],
  camera: { pos: [2.5, 1.8, 2.3], target: [0, 1.1, 0] },
};

// --- Selkä --------------------------------------------------------------------

const leuanveto: ExerciseAnimation = {
  duration: 3,
  base: { hip: [-10, 0, 0], knee: [70, 0, 0], ankle: [20, 0, 0], hands: [0.22, 2.25, 0.02] },
  keys: rep(
    { pos: [0, 1.06, -0.03], rot: [0, 0, 0] },
    { pos: [0, 1.52, -0.09], rot: [-6, 0, 0], neck: [-10, 0, 0] },
    0.08,
  ),
  props: ["pullupBar"],
  highlight: ["back", "upperArms", "forearms"],
  camera: { pos: [2.6, 1.9, 2.8], target: [0, 1.35, 0] },
};

const HINGE: Pose = { pos: [0, 0.86, -0.18], rot: [55, 0, 0], spine: [5, 0, 0], neck: [-40, 0, 0] };

const kulmasoutu: ExerciseAnimation = {
  duration: 2.6,
  feet: { x: 0.13, z: 0 },
  base: HINGE,
  keys: rep({ hands: [0.235, 0.57, 0.16] }, { hands: [0.24, 0.85, 0.13] }, 0.08),
  props: ["barbell"],
  highlight: ["back", "upperArms", "shoulders"],
};

const takaolkapaa: ExerciseAnimation = {
  duration: 2.6,
  feet: { x: 0.13, z: 0 },
  base: { ...HINGE, elbow: [-15, 0, 0] },
  keys: rep({ shoulder: [-60, 0, 8] }, { shoulder: [-60, 0, 80] }, 0.08),
  props: ["dumbbells"],
  highlight: ["shoulders", "back"],
};

const superman: ExerciseAnimation = {
  duration: 3,
  // Jalkapöydät lattiaa vasten (nilkka ojennettuna), jotta varpaat eivät mene lattian läpi.
  base: { pos: [0, 0.12, 0], rot: [90, 0, 0], neck: [-8, 0, 0], shoulder: [-170, 0, 15], ankle: [55, 0, 0] },
  keys: rep(
    { hip: [0, 0, 5] },
    { spine: [-15, 0, 0], chest: [-10, 0, 0], neck: [-10, 0, 0], shoulder: [-175, 0, 15], hip: [15, 0, 5] },
    0.15,
  ),
  props: ["mat"],
  highlight: ["back", "glutes"],
  camera: { pos: [2.9, 1.2, 0.9], target: [0, 0.2, 0.3] },
};

// --- Olkapäät -----------------------------------------------------------------

const pystypunnerrus: ExerciseAnimation = {
  duration: 2.6,
  feet: FEET,
  base: STAND,
  keys: rep({ hands: [0.25, 1.5, 0.14] }, { hands: [0.25, 2.18, 0.0], neck: [0, 0, 0] }),
  props: ["barbell"],
  highlight: ["shoulders", "upperArms"],
  camera: { pos: [2.6, 1.9, 2.9], target: [0, 1.2, 0] },
};

const vipunostoSivu: ExerciseAnimation = {
  duration: 2.4,
  feet: FEET,
  base: { ...STAND, elbow: [-15, 0, 0] },
  keys: rep({ shoulder: [0, 0, 8] }, { shoulder: [0, 0, 85] }),
  props: ["dumbbells"],
  highlight: ["shoulders"],
  camera: { pos: [0.6, 1.5, 3.4], target: [0, 1.1, 0] },
};

const vipunostoEteen: ExerciseAnimation = {
  duration: 2.4,
  feet: FEET,
  base: { ...STAND, elbow: [-8, 0, 0] },
  keys: rep({ shoulder: [-5, 0, 5] }, { shoulder: [-90, 0, 5] }),
  props: ["dumbbells"],
  highlight: ["shoulders"],
};

// --- Kädet --------------------------------------------------------------------

const hauiskaanto: ExerciseAnimation = {
  duration: 2.4,
  feet: FEET,
  base: { ...STAND, shoulder: [0, 0, 6] },
  keys: rep({ elbow: [-8, 0, 0] }, { elbow: [-140, 0, 0] }),
  props: ["dumbbells"],
  highlight: ["upperArms"],
  camera: { pos: [2.6, 1.4, 1.6], target: [0, 1.05, 0] },
};

const vasarakaanto: ExerciseAnimation = {
  ...hauiskaanto,
  base: { ...STAND, shoulder: [0, 0, 6], wrist: [0, 90, 0] },
  highlight: ["upperArms", "forearms"],
};

const ojentajaPaanYli: ExerciseAnimation = {
  duration: 2.6,
  feet: FEET,
  base: { ...STAND, shoulder: [-172, 0, 10] },
  keys: rep({ elbow: [0, 0, 0] }, { elbow: [-130, 0, 0] }),
  props: ["dumbbells"],
  highlight: ["upperArms"],
  camera: { pos: [3.0, 1.9, 1.7], target: [0, 1.35, 0] },
};

// --- Keskivartalo -------------------------------------------------------------

const PLANK_FOREARM: Pose = {
  pos: [0, 0.28, -0.57],
  rot: [84, 0, 0],
  shoulder: [-90, 0, 5],
  elbow: [-90, 0, 0],
  neck: [-10, 0, 0],
  hip: [0, 0, 3],
  ankle: [-45, 0, 0],
};

const lankku: ExerciseAnimation = {
  duration: 4,
  keys: rep(PLANK_FOREARM, { ...PLANK_FOREARM, spine: [-2, 0, 0], neck: [-14, 0, 0] }),
  props: ["mat"],
  highlight: ["abs", "shoulders"],
  camera: FLOOR_CAM,
};

const SUPINE: Pose = { pos: [0, 0.11, 0], rot: [-90, 0, 0] };

const vatsarutistus: ExerciseAnimation = {
  duration: 2.4,
  feet: { x: 0.12, z: 0.42 },
  base: { ...SUPINE, shoulder: [-10, 0, 10] },
  keys: rep(
    { neck: [5, 0, 0] },
    { spine: [15, 0, 0], chest: [10, 0, 0], neck: [15, 0, 0], shoulder: [-30, 0, 10] },
    0.1,
  ),
  props: ["mat"],
  highlight: ["abs"],
  camera: SIDE_CAM,
};

const jalkojenNosto: ExerciseAnimation = {
  duration: 3,
  base: { ...SUPINE, shoulder: [0, 0, 15], ankle: [20, 0, 0] },
  keys: rep({ hip: [-8, 0, 2] }, { hip: [-85, 0, 2] }),
  props: ["mat"],
  highlight: ["abs", "thighs"],
  camera: SIDE_CAM,
};

const TWIST_BASE: Pose = {
  pos: [0, 0.13, 0],
  rot: [-45, 0, 0],
  hip: [-90, 0, 6],
  knee: [90, 0, 0],
  shoulder: [-40, 0, -20],
  elbow: [-60, 0, 0],
};
const venalainenKierto: ExerciseAnimation = {
  duration: 2.4,
  base: TWIST_BASE,
  keys: [
    { t: 0, pose: {} },
    { t: 0.25, pose: { spine: [0, 30, 0], chest: [0, 15, 0] } },
    { t: 0.5, pose: {} },
    { t: 0.75, pose: { spine: [0, -30, 0], chest: [0, -15, 0] } },
    { t: 1, pose: {} },
  ],
  props: ["mat"],
  highlight: ["abs"],
  camera: FLOOR_CAM,
};

// Polvi tuodaan rintaa kohti niin, että jalkaterä ja polvi pysyvät lattian yläpuolella.
const climberL: Pose = { hipL: [-75, 0, 3], kneeL: [120, 0, 0], hipR: [0, 0, 3], kneeR: [0, 0, 0] };
const climberR: Pose = { hipR: [-75, 0, 3], kneeR: [120, 0, 0], hipL: [0, 0, 3], kneeL: [0, 0, 0] };
// Jalkojen vaihdossa molemmat polvet koukussa, jotta liikkuva jalka ei raahaa lattian läpi.
const climberSwitch: Pose = { hipL: [-35, 0, 3], kneeL: [100, 0, 0], hipR: [-35, 0, 3], kneeR: [100, 0, 0] };
const vuorikiipeilija: ExerciseAnimation = {
  duration: 1.1,
  base: { ...PLANK_HIGH, pos: [0, 0.48, -0.545], rot: [73, 0, 0] },
  keys: [
    { t: 0, pose: climberL },
    { t: 0.25, pose: climberSwitch },
    { t: 0.5, pose: climberR },
    { t: 0.75, pose: climberSwitch },
    { t: 1, pose: climberL },
  ],
  props: ["mat"],
  highlight: ["abs", "thighs", "shoulders"],
  camera: FLOOR_CAM,
};

// --- Koko keho ----------------------------------------------------------------

const haarahyppy: ExerciseAnimation = {
  duration: 1.2,
  keys: [
    { t: 0, pose: { ...STAND, ...ARMS_DOWN } },
    { t: 0.25, pose: { ...STAND, lift: 0.08, hip: [0, 0, 7], ankle: [0, 0, -7], shoulder: [0, 0, 90], ankleL: [25, 0, -7], ankleR: [25, 0, -7] } },
    { t: 0.5, pose: { pos: [0, 0.97, 0], hip: [0, 0, 14], ankle: [0, 0, -14], shoulder: [0, 0, 165], elbow: [-8, 0, 0] } },
    { t: 0.75, pose: { ...STAND, lift: 0.08, hip: [0, 0, 7], ankle: [0, 0, -7], shoulder: [0, 0, 90], ankleL: [25, 0, -7], ankleR: [25, 0, -7] } },
    { t: 1, pose: { ...STAND, ...ARMS_DOWN } },
  ],
  highlight: ["thighs", "shoulders"],
  camera: { pos: [0.8, 1.4, 3.6], target: [0, 0.95, 0] },
};

// Burpee (#95): kädet ja jalat naulattu joka avainkehyksessä, jotta raajat eivät mene lattian
// läpi siirtymissä eikä naulauksen alku tai loppu nykäise.
const BURPEE_FEET: Vec3 = [0.14, 0.08, 0];
const BURPEE_HANDS_FLOOR: Vec3 = [0.24, 0.04, 0.35];
const burpeeStand: Pose = { ...STAND, feetAt: BURPEE_FEET, hands: [0.19, 0.955, 0.0] };
const burpeeSquat: Pose = {
  pos: [0, 0.42, -0.12],
  rot: [72, 0, 0],
  neck: [-30, 0, 0],
  feetAt: BURPEE_FEET,
  hands: BURPEE_HANDS_FLOOR,
};
const burpeePlank: Pose = {
  pos: [0, 0.42, -0.215],
  rot: [76, 0, 0],
  neck: [-10, 0, 0],
  hip: [0, 0, 3],
  // Varpaat lattialla, kantapäät ylhäällä
  feetAt: [0.14, 0.18, -1.11],
  ankle: [40, 0, 0],
  hands: BURPEE_HANDS_FLOOR,
};
// Jalat hypätään taakse ja takaisin: jalkaterät ja polvet irti lattiasta siirtymän ajan.
const burpeeHop: Pose = {
  pos: [0, 0.5, -0.17],
  rot: [74, 0, 0],
  neck: [-20, 0, 0],
  feetAt: [0.14, 0.25, -0.55],
  ankle: [20, 0, 0],
  hands: BURPEE_HANDS_FLOOR,
};
const burpee: ExerciseAnimation = {
  duration: 3.4,
  keys: [
    { t: 0, pose: burpeeStand },
    { t: 0.14, pose: burpeeSquat },
    { t: 0.21, pose: burpeeHop },
    { t: 0.28, pose: burpeePlank },
    { t: 0.4, pose: burpeePlank },
    { t: 0.47, pose: burpeeHop },
    { t: 0.54, pose: burpeeSquat },
    { t: 0.66, pose: { ...burpeeStand, hands: [0.2, 1.5, 0.3] } },
    // Hyppy: lantio ja jalat ylös, varpaat osoittavat alas
    { t: 0.77, pose: { ...STAND, pos: [0, 1.245, 0], feetAt: [0.14, 0.33, 0], ankle: [30, 0, 0], hands: [0.18, 2.3, 0.05] } },
    { t: 0.85, pose: { ...burpeeStand, hands: [0.2, 2.05, 0.05] } },
    // Kädet lasketaan edestä, jotta kyynärpää ei käänny ympäri
    { t: 0.92, pose: { ...burpeeStand, hands: [0.24, 1.45, 0.4] } },
    { t: 1, pose: burpeeStand },
  ],
  props: ["mat"],
  highlight: ["thighs", "chestFront", "abs", "shoulders"],
  camera: { pos: [3.3, 1.7, 2.7], target: [0, 0.9, -0.3] },
};

const kahvakuula: ExerciseAnimation = {
  duration: 1.6,
  feet: { x: 0.17, z: 0, toeOut: 10 },
  keys: rep(
    { pos: [0, 0.82, -0.25], rot: [60, 0, 0], neck: [-40, 0, 0], hands: [0.05, 0.61, -0.08] },
    { ...STAND, hands: [0.04, 1.45, 0.6] },
  ),
  props: ["kettlebell"],
  highlight: ["glutes", "back", "thighs"],
};

// --- Kotitreeni: kuminauha ja käsipainot (#44) -----------------------------------

const BAND_CAM = { pos: [2.7, 1.6, 2.2] as [number, number, number], target: [0, 1.1, 0.3] as [number, number, number] };
const SOFT_KNEE: Pose = { pos: [0, 0.97, -0.02], rot: [4, 0, 0] };

const nauhasoutu: ExerciseAnimation = {
  duration: 2.6,
  feet: FEET,
  base: SOFT_KNEE,
  keys: rep({ hands: [0.2, 1.12, 0.47] }, { hands: [0.24, 1.07, 0.06] }, 0.1),
  props: ["band"],
  band: { anchor: [0, 1.1, 1.3] },
  highlight: ["back", "upperArms"],
  camera: BAND_CAM,
};

const facePull: ExerciseAnimation = {
  duration: 2.6,
  feet: FEET,
  base: SOFT_KNEE,
  keys: rep({ hands: [0.12, 1.55, 0.48] }, { hands: [0.3, 1.62, 0.06] }, 0.12),
  props: ["band"],
  band: { anchor: [0, 1.7, 1.3] },
  highlight: ["shoulders", "back"],
  camera: BAND_CAM,
};

const rintapunnerrusNauha: ExerciseAnimation = {
  duration: 2.4,
  feet: { x: 0.12, z: 0.18, zR: -0.18 },
  base: { pos: [0, 0.96, 0], rot: [8, 0, 0] },
  keys: rep({ hands: [0.26, 1.3, 0.08] }, { hands: [0.12, 1.3, 0.52] }),
  props: ["band"],
  band: { anchor: [0, 1.25, -1.0] },
  highlight: ["chestFront", "upperArms", "shoulders"],
  camera: { pos: [2.6, 1.6, 1.4], target: [0, 1.1, 0] },
};

const pallof: ExerciseAnimation = {
  duration: 3,
  feet: { x: 0.17, z: 0 },
  base: { pos: [0, 0.95, -0.02] },
  keys: rep({ hands: [0.04, 1.18, 0.16] }, { hands: [0.035, 1.2, 0.49] }, 0.3),
  props: ["band"],
  band: { anchor: [-1.1, 1.18, 0.25] },
  highlight: ["abs"],
  camera: { pos: [0.8, 1.6, 3.2], target: [0, 1.0, 0] },
};

const nauhahauis: ExerciseAnimation = {
  ...hauiskaanto,
  props: ["band"],
  band: { anchor: "feet" },
};

const nauhaojentaja: ExerciseAnimation = {
  duration: 2.4,
  feet: FEET,
  base: { pos: [0, 0.97, -0.03], rot: [10, 0, 0] },
  keys: rep({ hands: [0.14, 1.32, 0.24] }, { hands: [0.16, 0.93, 0.15] }),
  props: ["band"],
  band: { anchor: [0, 2.15, 0.55] },
  highlight: ["upperArms"],
  camera: { pos: [2.6, 1.5, 1.6], target: [0, 1.1, 0] },
};

const gobletKyykky: ExerciseAnimation = {
  duration: 3,
  feet: { x: 0.18, z: 0, toeOut: 20 },
  keys: rep(
    { ...STAND, hands: [0.05, 1.28, 0.2] },
    { ...squatBottom, rot: [30, 0, 0], hands: [0.05, 0.86, 0.32] },
  ),
  props: ["dumbbells"],
  highlight: ["thighs", "glutes"],
};

const bulgarialainen: ExerciseAnimation = {
  duration: 3.2,
  feet: { x: 0.12, z: 0.45, zR: -0.5, yR: 0.36, pitchR: 70 },
  base: ARMS_DOWN,
  keys: rep({ pos: [0, 0.98, 0.02], rot: [6, 0, 0] }, { pos: [0, 0.6, -0.02], rot: [12, 0, 0] }),
  props: ["dumbbells", "bench"],
  bench: [-0.12, 0.44, -0.75],
  highlight: ["thighs", "glutes"],
  camera: { pos: [3.4, 1.5, 0.9], target: [0, 0.65, -0.2] },
};

const yhdenKadenSoutu: ExerciseAnimation = {
  duration: 2.6,
  feet: { x: 0.2, z: 0.15, zR: -0.25 },
  base: { pos: [0, 0.9, -0.1], rot: [60, 0, 0], neck: [-35, 0, 0], handR: [-0.2, 0.7, 0.44] },
  keys: rep({ handL: [0.23, 0.6, 0.23] }, { handL: [0.26, 0.8, 0.05] }, 0.1),
  props: ["dumbbells"],
  highlight: ["back", "upperArms"],
  camera: { pos: [2.4, 1.4, 2.0], target: [0, 0.7, 0.1] },
};

const kasipainomaastaveto: ExerciseAnimation = {
  duration: 3.2,
  feet: FEET,
  keys: rep(
    { ...STAND, hands: [0.2, 0.95, 0.06] },
    { pos: [0, 0.72, -0.26], rot: [68, 0, 0], spine: [5, 0, 0], neck: [-38, 0, 0], hands: [0.2, 0.3, 0.12] },
    0.08,
  ),
  props: ["dumbbells"],
  highlight: ["glutes", "thighs", "back"],
};

const lattiapunnerrus: ExerciseAnimation = {
  duration: 2.8,
  feet: { x: 0.14, z: 0.42 },
  base: { pos: [0, 0.11, 0], rot: [-90, 0, 0], neck: [5, 0, 0] },
  keys: rep({ hands: [0.2, 0.73, -0.5] }, { hands: [0.34, 0.3, -0.46] }),
  props: ["mat", "dumbbells"],
  highlight: ["chestFront", "upperArms", "shoulders"],
  camera: FLOOR_CAM,
};

const kasipainopysty: ExerciseAnimation = {
  duration: 2.6,
  feet: FEET,
  base: STAND,
  keys: rep({ hands: [0.3, 1.5, 0.06] }, { hands: [0.22, 2.15, 0.0] }),
  props: ["dumbbells"],
  highlight: ["shoulders", "upperArms"],
  camera: { pos: [2.6, 1.9, 2.9], target: [0, 1.2, 0] },
};


// --- Ryhti ja keskivartalo (#86) --------------------------------------------------
// Lantion asentoa ja istumatyötä tukevat liikkeet. Kaikki raajat ovat suoraa kinematiikkaa
// tai pysyvät samassa IK-kohteessa koko toiston, jotta siirtymissä ei tule nykäyksiä (#95).

const { SIDE_LYING } = BASE_POSES;

/** Nelinkontin ilman IK:ta: reidet ja käsivarret pystysuorassa. */
const QUAD_FK: Pose = {
  pos: [0, 0.53, 0],
  rot: [80, 0, 0],
  hip: [-80, 0, 2],
  knee: [90, 0, 0],
  ankle: [60, 0, 0],
  shoulder: [-77, 0, 4],
  elbow: [0, 0, 0],
  neck: [-20, 0, 0],
};

const lintukoira: ExerciseAnimation = {
  duration: 4,
  base: QUAD_FK,
  keys: [
    { t: 0, pose: {} },
    { t: 0.22, pose: { shoulderL: [-172, 0, 6], hipR: [2, 0, 2], kneeR: [0, 0, 0], ankleR: [40, 0, 0] } },
    { t: 0.3, pose: { shoulderL: [-172, 0, 6], hipR: [2, 0, 2], kneeR: [0, 0, 0], ankleR: [40, 0, 0] } },
    { t: 0.5, pose: {} },
    { t: 0.72, pose: { shoulderR: [-172, 0, 6], hipL: [2, 0, 2], kneeL: [0, 0, 0], ankleL: [40, 0, 0] } },
    { t: 0.8, pose: { shoulderR: [-172, 0, 6], hipL: [2, 0, 2], kneeL: [0, 0, 0], ankleL: [40, 0, 0] } },
    { t: 1, pose: {} },
  ],
  props: ["mat"],
  highlight: ["back", "glutes", "abs"],
  camera: FLOOR_CAM,
};

/** Kylkilankku oikean kyynärvarren varassa, vasen kylki ylöspäin. */
const SIDE_PLANK: Pose = {
  pos: [0, 0.39, 0],
  rot: [0, 0, 77],
  hip: [0, 0, 2],
  ankle: [0, 0, 0],
  shoulderR: [0, 0, 78],
  elbowR: [-90, 0, 0],
  shoulderL: [0, 0, 8],
  elbowL: [-15, 0, 0],
  neck: [0, 0, -18],
};

const kylkilankku: ExerciseAnimation = {
  duration: 4,
  keys: rep(SIDE_PLANK, { ...SIDE_PLANK, pos: [0, 0.4, 0], rot: [0, 0, 77.5] }),
  props: ["mat"],
  highlight: ["abs", "glutes"],
  camera: { pos: [0.6, 1.2, 2.6], target: [0, 0.3, 0] },
};

const yhdenJalanPakaranosto: ExerciseAnimation = {
  duration: 2.8,
  base: { shoulder: [0, 0, 12], neck: [10, 0, 0], footAtL: [0.13, 0.08, 0.42], ankleL: [0, 0, 0], kneeR: [0, 0, 0], ankleR: [20, 0, 0] },
  keys: rep(
    { pos: [0, 0.11, 0], rot: [-90, 0, 0], hipR: [-40, 0, 3] },
    { pos: [0, 0.38, -0.08], rot: [-119, 0, 0], neck: [32, 0, 0], shoulder: [28, 0, 12], hipR: [-8, 0, 3] },
    0.12,
  ),
  props: ["mat"],
  highlight: ["glutes", "thighs"],
  camera: SIDE_CAM,
};

/** Simpukka: polvet koukussa kylkimakuulla, jalkaterät yhdessä; ylempi polvi aukeaa. */
// Jalkaterät lepoasennon kohdalle (oikean puolen kohde annetaan vasemman konventiolla).
const CLAM_FEET: { L: Vec3; R: Vec3 } = { L: [0.665, 0.33, 0.007], R: [-0.665, 0.14, 0.007] };
const simpukka: ExerciseAnimation = {
  duration: 2.6,
  base: { ...SIDE_LYING, pos: [0, 0.235, 0], hip: [-45, 0, 0], footAtL: CLAM_FEET.L, footAtR: CLAM_FEET.R, ankle: [0, 0, 90] },
  keys: rep({ hipL: [-45, -18, 0] }, { hipL: [-45, -62, 0] }, 0.1),
  props: ["mat"],
  highlight: ["glutes"],
  camera: { pos: [0.4, 1.4, 2.4], target: [0, 0.25, 0] },
};

/** Sivuaskeleet nauha jalkojen alla: puolikyykky, vasen jalka ulos ja takaisin, sitten oikea. */
const LATERAL_FOOT: Vec3 = [0.16, 0.08, 0];
const lateralBase: Pose = { pos: [0, 0.86, -0.06], rot: [18, 0, 0], neck: [-14, 0, 0], hands: [0.2, 0.78, 0.18], ankle: [0, 0, 0] };
const sivuaskeleet: ExerciseAnimation = {
  duration: 3.2,
  base: lateralBase,
  keys: [
    { t: 0, pose: { footAtL: LATERAL_FOOT, footAtR: LATERAL_FOOT } },
    { t: 0.12, pose: { footAtL: [0.25, 0.16, 0], footAtR: LATERAL_FOOT, pos: [0, 0.87, -0.06] } },
    { t: 0.25, pose: { footAtL: [0.34, 0.08, 0], footAtR: LATERAL_FOOT, pos: [0.08, 0.84, -0.06] } },
    { t: 0.5, pose: { footAtL: LATERAL_FOOT, footAtR: LATERAL_FOOT } },
    { t: 0.62, pose: { footAtL: LATERAL_FOOT, footAtR: [0.25, 0.16, 0], pos: [0, 0.87, -0.06] } },
    { t: 0.75, pose: { footAtL: LATERAL_FOOT, footAtR: [0.34, 0.08, 0], pos: [-0.08, 0.84, -0.06] } },
    { t: 1, pose: { footAtL: LATERAL_FOOT, footAtR: LATERAL_FOOT } },
  ],
  props: ["band"],
  band: { anchor: "feet" },
  highlight: ["glutes", "thighs"],
  camera: { pos: [0.6, 1.3, 3.0], target: [0, 0.6, 0] },
};

const erotteluveto: ExerciseAnimation = {
  duration: 2.4,
  feet: FEET,
  base: STAND,
  keys: rep({ hands: [0.2, 1.42, 0.55] }, { hands: [0.74, 1.44, 0.1] }, 0.12),
  props: ["band"],
  highlight: ["back", "shoulders"],
  camera: { pos: [1.4, 1.8, 2.8], target: [0, 1.3, 0] },
};

/** Kahvakuulan halo: kuula kiertää pään ympäri, kyynärpäät ylhäällä. Kädet yhdessä. */
const haloAt = (p: Vec3): Pose => ({ handL: [p[0] + 0.04, p[1], p[2]], handR: [-(p[0] - 0.04), p[1], p[2]] });
const halo: ExerciseAnimation = {
  duration: 3.2,
  feet: FEET,
  base: STAND,
  keys: [
    { t: 0, pose: haloAt([0, 1.6, 0.28]) },
    { t: 0.25, pose: haloAt([0.24, 1.82, 0.02]) },
    { t: 0.5, pose: haloAt([0, 1.84, -0.2]) },
    { t: 0.75, pose: haloAt([-0.24, 1.82, 0.02]) },
    { t: 1, pose: haloAt([0, 1.6, 0.28]) },
  ],
  props: ["kettlebell"],
  highlight: ["shoulders", "abs"],
  camera: { pos: [1.6, 1.9, 2.6], target: [0, 1.4, 0] },
};

export const ANIMATIONS: Record<string, ExerciseAnimation> = {
  kyykky,
  takakyykky,
  sumokyykky,
  maastaveto,
  romanialainen,
  askelkyykky,
  pakaranosto,
  pohjenousu,
  penkkipunnerrus,
  kasipainopenkki,
  punnerrus,
  dipit,
  leuanveto,
  kulmasoutu,
  takaolkapaa,
  superman,
  pystypunnerrus,
  vipunostoSivu,
  vipunostoEteen,
  hauiskaanto,
  vasarakaanto,
  ojentajaPaanYli,
  lankku,
  vatsarutistus,
  jalkojenNosto,
  venalainenKierto,
  vuorikiipeilija,
  haarahyppy,
  burpee,
  kahvakuula,
  nauhasoutu,
  "face-pull": facePull,
  "rintapunnerrus-nauhalla": rintapunnerrusNauha,
  "pallof-punnerrus": pallof,
  nauhahauiskaanto: nauhahauis,
  nauhaojentaja,
  "goblet-kyykky": gobletKyykky,
  "bulgarialainen-askelkyykky": bulgarialainen,
  "yhden-kaden-soutu": yhdenKadenSoutu,
  kasipainomaastaveto,
  lattiapunnerrus,
  kasipainopystypunnerrus: kasipainopysty,
  // Sama liike kuin venytysrutiinin kuollut ötökkä, joten animaatio on yhteinen.
  "kuollut-karpanen": STRETCH_ANIMATIONS["kuollut-otokka"],
  lintukoira,
  kylkilankku,
  "yhden-jalan-pakaranosto": yhdenJalanPakaranosto,
  simpukka,
  "sivuaskeleet-nauhalla": sivuaskeleet,
  erotteluveto,
  "kahvakuulan-halo": halo,
};
