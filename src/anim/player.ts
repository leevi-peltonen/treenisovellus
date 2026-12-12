import * as THREE from "three";
import { DIM, JOINTS, type JointName, type Mannequin } from "./mannequin";
import type { ExerciseAnimation, Pose, SymJoint, Vec3 } from "./types";

const D2R = Math.PI / 180;
const SYM: SymJoint[] = ["shoulder", "elbow", "wrist", "hip", "knee", "ankle"];
const DEFAULT_POS: Vec3 = [0, DIM.pelvisY - 0.005, 0];

/** Täysin ratkaistu asento: jokaiselle nivelelle kulmat + lantion paikka. */
interface Resolved {
  joints: Record<JointName, Vec3>;
  pos: Vec3;
  rot: Vec3;
  handL?: Vec3;
  handR?: Vec3;
  footL?: Vec3;
  footR?: Vec3;
  kneeL?: Vec3;
  kneeR?: Vec3;
  heel: number;
  lift: number;
}

/** Hengityksen oletusliike pidossa: rintakehä nousee ja hartiat avautuvat hieman. */
const DEFAULT_BREATHE: Pose = { chest: [-2.5, 0, 0], neck: [1.5, 0, 0], shoulder: [-1.5, 0, 1] };

const mirror = (v: Vec3): Vec3 => [v[0], -v[1], -v[2]];
const mirrorPoint = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];

function resolve(base: Pose, pose: Pose): Resolved {
  const p: Pose = { ...base, ...pose };
  const joints = {} as Record<JointName, Vec3>;
  for (const j of JOINTS) joints[j] = [0, 0, 0];
  joints.spine = p.spine ?? [0, 0, 0];
  joints.chest = p.chest ?? [0, 0, 0];
  joints.neck = p.neck ?? [0, 0, 0];
  for (const s of SYM) {
    const v = p[s];
    if (v) {
      joints[`${s}L` as JointName] = v;
      joints[`${s}R` as JointName] = mirror(v);
    }
    const l = p[`${s}L`];
    const r = p[`${s}R`];
    if (l) joints[`${s}L` as JointName] = l;
    if (r) joints[`${s}R` as JointName] = mirror(r); // myös oikea annetaan "vasemman" konventiolla
  }
  // Oikean puolen kohteet annetaan vasemman konventiolla ja peilataan, kuten `handR`.
  const pair = (both?: Vec3, l?: Vec3, r?: Vec3): [Vec3 | undefined, Vec3 | undefined] => [
    l ?? both,
    r ? mirrorPoint(r) : both ? mirrorPoint(both) : undefined,
  ];
  const [handL, handR] = pair(p.hands, p.handL, p.handR);
  const [footL, footR] = pair(p.feetAt, p.footAtL, p.footAtR);
  const [kneeL, kneeR] = pair(p.kneesAt, p.kneeAtL, p.kneeAtR);
  return {
    joints,
    pos: p.pos ?? DEFAULT_POS,
    rot: p.rot ?? [0, 0, 0],
    handL,
    handR,
    footL,
    footR,
    kneeL,
    kneeR,
    heel: p.heel ?? 0,
    lift: p.lift ?? 0,
  };
}

/**
 * Peilaa koko asennon x-akselin yli: vasen ja oikea vaihtavat paikkaa. Näin toispuolinen
 * venytys kirjoitetaan vain vasemmalle puolelle ja oikea saadaan tästä.
 */
function mirrorResolved(r: Resolved): Resolved {
  const joints = {} as Record<JointName, Vec3>;
  for (const j of JOINTS) {
    const other = j.endsWith("L") ? j.slice(0, -1) + "R" : j.endsWith("R") ? j.slice(0, -1) + "L" : j;
    joints[j] = mirror(r.joints[other as JointName]);
  }
  const mp = (v?: Vec3) => (v ? mirrorPoint(v) : undefined);
  return {
    joints,
    pos: mirrorPoint(r.pos),
    rot: mirror(r.rot),
    handL: mp(r.handR),
    handR: mp(r.handL),
    footL: mp(r.footR),
    footR: mp(r.footL),
    kneeL: mp(r.kneeR),
    kneeR: mp(r.kneeL),
    heel: r.heel,
    lift: r.lift,
  };
}

/** Lisää hengitysliikkeen (`delta`-kulmat kerrottuna `amount`illa) asentoon. */
function addBreath(r: Resolved, delta: Resolved, amount: number): Resolved {
  const joints = {} as Record<JointName, Vec3>;
  for (const j of JOINTS) {
    const a = r.joints[j];
    const d = delta.joints[j];
    joints[j] = [a[0] + d[0] * amount, a[1] + d[1] * amount, a[2] + d[2] * amount];
  }
  return { ...r, joints, lift: r.lift + delta.lift * amount };
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const lerp3 = (a: Vec3, b: Vec3, u: number): Vec3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
const ease = (u: number) => u * u * (3 - 2 * u);

function blend(a: Resolved, b: Resolved, u: number): Resolved {
  const joints = {} as Record<JointName, Vec3>;
  for (const j of JOINTS) joints[j] = lerp3(a.joints[j], b.joints[j], u);
  // Jos kohde on vain toisessa avainkehyksessä, naulaus irtoaa tai alkaa puolivälissä.
  const hand = (x?: Vec3, y?: Vec3) => (x && y ? lerp3(x, y, u) : u < 0.5 ? x : y);
  return {
    joints,
    pos: lerp3(a.pos, b.pos, u),
    rot: lerp3(a.rot, b.rot, u),
    handL: hand(a.handL, b.handL),
    handR: hand(a.handR, b.handR),
    footL: hand(a.footL, b.footL),
    footR: hand(a.footR, b.footR),
    kneeL: hand(a.kneeL, b.kneeL),
    kneeR: hand(a.kneeR, b.kneeR),
    heel: lerp(a.heel, b.heel, u),
    lift: lerp(a.lift, b.lift, u),
  };
}

// Apuvektorit (vältetään roskankeruuta animaatiosilmukassa)
const vA = new THREE.Vector3();
const vB = new THREE.Vector3();
const qA = new THREE.Quaternion();
const qB = new THREE.Quaternion();
const eA = new THREE.Euler();

/**
 * Kahden luun käänteiskinematiikka. Kääntää `upper`-niveltä (Z = loitonnus, X = taivutus)
 * ja `lower`-niveltä (X) niin, että ketjun pää osuu maailman pisteeseen `target`.
 * `bend` = +1 polvelle (taipuu taakse), -1 kyynärpäälle (taipuu eteen).
 */
function solveTwoBone(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  l1: number,
  l2: number,
  target: THREE.Vector3,
  bend: 1 | -1,
) {
  const parent = upper.parent!;
  parent.updateWorldMatrix(true, false);
  const origin = vA.copy(upper.position).applyMatrix4(parent.matrixWorld);
  parent.getWorldQuaternion(qA);
  const d = vB.copy(target).sub(origin).applyQuaternion(qA.invert());
  const D = Math.min(Math.max(d.length(), Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-4);
  const cosK = (D * D - l1 * l1 - l2 * l2) / (2 * l1 * l2);
  const k = Math.acos(THREE.MathUtils.clamp(cosK, -1, 1));
  const alpha = Math.atan2(l2 * Math.sin(k), l1 + l2 * Math.cos(k));
  const a = Math.asin(THREE.MathUtils.clamp(d.x / Math.max(d.length(), 1e-6), -1, 1));
  const beta = Math.atan2(-d.z, -d.y);
  // Taivutuskulma kierretään luun oman X-akselin ympäri, jotta ketjun pää osuu kohteeseen
  // myös silloin, kun kohde on sivulla (esim. polvet ulos perhosvenytyksessä).
  upper.quaternion.setFromEuler(eA.set(beta, 0, a, "XYZ")).multiply(qB.setFromAxisAngle(vA.set(1, 0, 0), -bend * alpha));
  lower.rotation.set(bend * k, 0, 0);
}

/** Kääntää yhden luun (`bone`, joka osoittaa paikallisesti -Y) osoittamaan pistettä `target`. */
function aimBone(bone: THREE.Object3D, target: THREE.Vector3, twistDeg: number) {
  const parent = bone.parent!;
  parent.updateWorldMatrix(true, false);
  const origin = vA.copy(bone.position).applyMatrix4(parent.matrixWorld);
  parent.getWorldQuaternion(qA);
  const d = vB.copy(target).sub(origin).applyQuaternion(qA.invert());
  const a = Math.asin(THREE.MathUtils.clamp(d.x / Math.max(d.length(), 1e-6), -1, 1));
  const beta = Math.atan2(-d.z, -d.y);
  bone.quaternion.setFromEuler(eA.set(beta, 0, a, "XYZ"));
  bone.quaternion.multiply(qB.setFromAxisAngle(vA.set(0, 1, 0), twistDeg * D2R));
}

/** Asettaa nivelen maailmassa annettuun asentoon (kulmat asteina) vanhemmasta riippumatta. */
function setWorldRotation(joint: THREE.Object3D, deg: Vec3) {
  joint.parent!.updateWorldMatrix(true, false);
  joint.parent!.getWorldQuaternion(qA);
  qB.setFromEuler(eA.set(deg[0] * D2R, deg[1] * D2R, deg[2] * D2R, "YXZ"));
  joint.quaternion.copy(qA.invert().multiply(qB));
}

/** Soittimen asetukset. */
export interface PlayerOptions {
  /** Toista animaatio peilattuna (toispuolisen venytyksen oikea puoli). */
  mirror?: boolean;
}

export class AnimationPlayer {
  private keys: { t: number; r: Resolved }[];
  private pinTarget: THREE.Vector3 | null = null;
  private breath: Resolved;
  readonly anim: ExerciseAnimation;
  readonly mirrored: boolean;
  private m: Mannequin;

  constructor(m: Mannequin, anim: ExerciseAnimation, options: PlayerOptions = {}) {
    this.m = m;
    this.anim = anim;
    this.mirrored = options.mirror ?? false;
    const base = anim.base ?? {};
    this.keys = anim.keys.map((k) => ({ t: k.t, r: resolve(base, k.pose) })).sort((x, y) => x.t - y.t);
    // Hengitys on erotus lepoasentoon, joten se lisätään mihin tahansa asentoon.
    const b = anim.breathe ?? DEFAULT_BREATHE;
    this.breath = resolve({}, { ...b, pos: [0, 0, 0] });
    if (anim.pinFeet && !anim.feet) {
      this.apply(this.keys[0].r, false);
      this.pinTarget = this.ankleCenter(new THREE.Vector3());
    }
  }

  /**
   * Asettaa hahmon asentoon ajanhetkellä `phase` (0–1). `breath` (0–1) lisää pidon
   * hengitysliikkeen: 0 = uloshengitys, 1 = sisäänhengityksen huippu.
   */
  setPhase(phase: number, breath = 0) {
    const ks = this.keys;
    let i = ks.length - 2;
    for (let j = 0; j < ks.length - 1; j++) {
      if (phase <= ks[j + 1].t) {
        i = j;
        break;
      }
    }
    const a = ks[Math.max(i, 0)];
    const b = ks[Math.min(i + 1, ks.length - 1)];
    const span = b.t - a.t;
    const u = span > 0 ? ease(THREE.MathUtils.clamp((phase - a.t) / span, 0, 1)) : 0;
    let r = blend(a.r, b.r, u);
    if (breath > 0) r = addBreath(r, this.breath, breath);
    this.apply(r, true);
  }

  private ankleCenter(out: THREE.Vector3) {
    this.m.root.updateMatrixWorld(true);
    const l = this.m.sites.ankleL.getWorldPosition(vA);
    const r = this.m.sites.ankleR.getWorldPosition(vB);
    return out.copy(l).add(r).multiplyScalar(0.5);
  }

  private apply(resolved: Resolved, pin: boolean) {
    const r = this.mirrored ? mirrorResolved(resolved) : resolved;
    const { joints: J } = this.m;
    for (const name of JOINTS) {
      const v = r.joints[name];
      J[name].rotation.set(v[0] * D2R, v[1] * D2R, v[2] * D2R);
    }
    J.pelvis.position.set(...r.pos);
    J.pelvis.rotation.set(r.rot[0] * D2R, r.rot[1] * D2R, r.rot[2] * D2R);

    if (pin && this.pinTarget) {
      const c = this.ankleCenter(new THREE.Vector3());
      J.pelvis.position.add(vA.copy(this.pinTarget).sub(c));
    }
    J.pelvis.position.y += r.lift;

    // Jalat lattiaan
    const feet = this.anim.feet;
    if (feet) {
      const heel = r.heel * D2R;
      const ankleY = DIM.ankleY + Math.sin(heel) * 0.17;
      const toeOut = (feet.toeOut ?? 0) * D2R;
      for (const side of ["L", "R"] as const) {
        const s = side === "L" ? 1 : -1;
        // Peilattuna jalat vaihtavat paikkaa, joten myös oikean jalan z-paikka vaihtuu.
        const own = (side === "R") !== this.mirrored;
        const z = own && feet.zR !== undefined ? feet.zR : feet.z;
        // Takajalka korokkeella (#44, bulgarialainen askelkyykky)
        const y = own && feet.yR !== undefined ? ankleY + feet.yR : ankleY;
        const target = new THREE.Vector3(s * feet.x, y, z - Math.sin(heel) * 0.08);
        const hip = J[`hip${side}`];
        const knee = J[`knee${side}`];
        const ankle = J[`ankle${side}`];
        solveTwoBone(hip, knee, DIM.thigh, DIM.shin, target, 1);
        knee.updateWorldMatrix(true, false);
        knee.getWorldQuaternion(qA);
        const pitch = own && feet.pitchR !== undefined ? feet.pitchR * D2R : heel;
        qB.setFromEuler(eA.set(pitch, s * toeOut, 0, "YXZ"));
        ankle.quaternion.copy(qA.invert().multiply(qB));
      }
    }

    // Naulatut jalkaterät ja polvet (esim. polviseisonta, nelinkontin)
    for (const side of ["L", "R"] as const) {
      const foot = side === "L" ? r.footL : r.footR;
      if (foot) {
        const hip = J[`hip${side}`];
        const target = new THREE.Vector3(...foot);
        solveTwoBone(hip, J[`knee${side}`], DIM.thigh, DIM.shin, target, 1);
        // Lonkan Y-kulma kääntää polvea lonkka–jalkaterä-akselin ympäri (esim. perhosvenytyksessä
        // polvet ulos), jalkaterä pysyy paikallaan.
        const pole = r.joints[`hip${side}`][1];
        if (pole) {
          hip.parent!.updateWorldMatrix(true, false);
          const axis = hip.parent!.worldToLocal(target.clone()).sub(hip.position).normalize();
          hip.quaternion.premultiply(qB.setFromAxisAngle(axis, pole * D2R));
        }
        setWorldRotation(J[`ankle${side}`], r.joints[`ankle${side}`]);
      }
      const knee = side === "L" ? r.kneeL : r.kneeR;
      if (knee) {
        aimBone(J[`hip${side}`], new THREE.Vector3(...knee), r.joints[`hip${side}`][1]);
        // Naulatun polven koukistus annetaan säären kulmana maailmassa (0 = suoraan alas,
        // 90 = vaakasuoraan taakse), jotta sääri pysyy lattialla vaikka lantio liikkuu.
        const k = J[`knee${side}`];
        J[`hip${side}`].updateWorldMatrix(true, false);
        const d = J[`hip${side}`].localToWorld(vA.set(0, -1, 0)).sub(J[`hip${side}`].getWorldPosition(vB));
        const thighAngle = Math.atan2(-d.z, -d.y) / D2R;
        const v = r.joints[`knee${side}`];
        k.rotation.set((v[0] - thighAngle) * D2R, v[1] * D2R, v[2] * D2R);
      }
    }

    // Kädet kohteeseen
    for (const side of ["L", "R"] as const) {
      const target = side === "L" ? r.handL : r.handR;
      if (!target) continue;
      const shoulder = J[`shoulder${side}`];
      const goal = new THREE.Vector3(...target);
      solveTwoBone(shoulder, J[`elbow${side}`], DIM.upperArm, DIM.forearm + 0.05, goal, -1);
      J[`wrist${side}`].rotation.set(0, 0, 0);
      // Olkapään Y-kulma kääntää kyynärpäätä olkapää–käsi-akselin ympäri (esim. kyynärpäät sivuille).
      const pole = r.joints[`shoulder${side}`][1];
      if (pole) {
        shoulder.parent!.updateWorldMatrix(true, false);
        const axis = shoulder.parent!.worldToLocal(goal).sub(shoulder.position).normalize();
        shoulder.quaternion.premultiply(qB.setFromAxisAngle(axis, pole * D2R));
      }
    }

    this.m.root.updateMatrixWorld(true);
  }
}
