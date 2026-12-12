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
  heel: number;
  lift: number;
}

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
  const handL = p.handL ?? p.hands;
  const handR = p.handR ? mirrorPoint(p.handR) : p.hands ? mirrorPoint(p.hands) : undefined;
  return {
    joints,
    pos: p.pos ?? DEFAULT_POS,
    rot: p.rot ?? [0, 0, 0],
    handL,
    handR,
    heel: p.heel ?? 0,
    lift: p.lift ?? 0,
  };
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const lerp3 = (a: Vec3, b: Vec3, u: number): Vec3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
const ease = (u: number) => u * u * (3 - 2 * u);

function blend(a: Resolved, b: Resolved, u: number): Resolved {
  const joints = {} as Record<JointName, Vec3>;
  for (const j of JOINTS) joints[j] = lerp3(a.joints[j], b.joints[j], u);
  const hand = (x?: Vec3, y?: Vec3) => (x && y ? lerp3(x, y, u) : (x ?? y));
  return {
    joints,
    pos: lerp3(a.pos, b.pos, u),
    rot: lerp3(a.rot, b.rot, u),
    handL: hand(a.handL, b.handL),
    handR: hand(a.handR, b.handR),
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
  upper.rotation.set(beta - bend * alpha, 0, a);
  lower.rotation.set(bend * k, 0, 0);
}

export class AnimationPlayer {
  private keys: { t: number; r: Resolved }[];
  private pinTarget: THREE.Vector3 | null = null;
  readonly anim: ExerciseAnimation;
  private m: Mannequin;

  constructor(m: Mannequin, anim: ExerciseAnimation) {
    this.m = m;
    this.anim = anim;
    const base = anim.base ?? {};
    this.keys = anim.keys.map((k) => ({ t: k.t, r: resolve(base, k.pose) })).sort((x, y) => x.t - y.t);
    if (anim.pinFeet && !anim.feet) {
      this.apply(this.keys[0].r, false);
      this.pinTarget = this.ankleCenter(new THREE.Vector3());
    }
  }

  /** Asettaa hahmon asentoon ajanhetkellä `phase` (0–1). */
  setPhase(phase: number) {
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
    this.apply(blend(a.r, b.r, u), true);
  }

  private ankleCenter(out: THREE.Vector3) {
    this.m.root.updateMatrixWorld(true);
    const l = this.m.sites.ankleL.getWorldPosition(vA);
    const r = this.m.sites.ankleR.getWorldPosition(vB);
    return out.copy(l).add(r).multiplyScalar(0.5);
  }

  private apply(r: Resolved, pin: boolean) {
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
        const z = side === "R" && feet.zR !== undefined ? feet.zR : feet.z;
        const target = new THREE.Vector3(s * feet.x, ankleY, z - Math.sin(heel) * 0.08);
        const hip = J[`hip${side}`];
        const knee = J[`knee${side}`];
        const ankle = J[`ankle${side}`];
        solveTwoBone(hip, knee, DIM.thigh, DIM.shin, target, 1);
        knee.updateWorldMatrix(true, false);
        knee.getWorldQuaternion(qA);
        qB.setFromEuler(eA.set(heel, s * toeOut, 0, "YXZ"));
        ankle.quaternion.copy(qA.invert().multiply(qB));
      }
    }

    // Kädet kohteeseen
    for (const side of ["L", "R"] as const) {
      const target = side === "L" ? r.handL : r.handR;
      if (!target) continue;
      solveTwoBone(
        J[`shoulder${side}`],
        J[`elbow${side}`],
        DIM.upperArm,
        DIM.forearm + 0.05,
        new THREE.Vector3(...target),
        -1,
      );
      J[`wrist${side}`].rotation.set(0, 0, 0);
    }

    this.m.root.updateMatrixWorld(true);
  }
}
