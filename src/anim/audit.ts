import * as THREE from "three";
import { createMannequin, JOINTS, type Mannequin } from "./mannequin";
import { AnimationPlayer } from "./player";
import type { ExerciseAnimation, Pose, Vec3 } from "./types";

/**
 * Animaatioiden automaattinen tarkistus (#93). Ajaa animaation hahmolla läpi ilman
 * piirtämistä ja mittaa virheitä, jotka näkyisivät silmällä: raajat lattian läpi, naulattu
 * jalka liukuu, käsi ei yllä kohteeseen, toisto ei pääty alkuasentoon tai nivel hyppää.
 */
export interface AnimationAudit {
  /** Hahmon alin kohta lattiaan nähden (m). Negatiivinen = lattian läpi. */
  lowestY: number;
  /** Suurin nivelen etäisyys alku- ja loppuasennon välillä (m). */
  loopGap: number;
  /** Naulattujen jalkaterien suurin liukuma vaakatasossa (m). 0, jos jalkoja ei ole naulattu. */
  footSlide: number;
  /** Suurin käden tai jalkaterän etäisyys IK-kohteestaan avainkehyksissä (m). */
  ikMiss: number;
  /** Suurin nivelen nopeus (m/s). Hyvin suuri arvo tarkoittaa nykäystä, esim. kyynärpää kääntyy. */
  maxSpeed: number;
}

/** Raja-arvot, joita testit ja galleria käyttävät. */
export const AUDIT_LIMITS: AnimationAudit = {
  lowestY: -0.03,
  loopGap: 0.01,
  footSlide: 0.02,
  ikMiss: 0.03,
  maxSpeed: 6,
};

/** Palauttaa rajat ylittävät mittarit suomeksi; tyhjä lista = kunnossa. */
export function auditProblems(a: AnimationAudit, limits: AnimationAudit = AUDIT_LIMITS): string[] {
  const out: string[] = [];
  const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;
  if (a.lowestY < limits.lowestY) out.push(`lattian läpi ${cm(-a.lowestY)}`);
  if (a.loopGap > limits.loopGap) out.push(`alku ja loppu eroavat ${cm(a.loopGap)}`);
  if (a.footSlide > limits.footSlide) out.push(`jalka liukuu ${cm(a.footSlide)}`);
  if (a.ikMiss > limits.ikMiss) out.push(`raaja ei yllä kohteeseen ${cm(a.ikMiss)}`);
  if (a.maxSpeed > limits.maxSpeed) out.push(`nykäys ${a.maxSpeed.toFixed(1)} m/s`);
  return out;
}

const SAMPLES = 120;

function points(m: Mannequin): THREE.Vector3[] {
  m.root.updateMatrixWorld(true);
  const pts = JOINTS.map((j) => m.joints[j].getWorldPosition(new THREE.Vector3()));
  for (const s of ["handL", "handR", "ankleL", "ankleR"] as const) pts.push(m.sites[s].getWorldPosition(new THREE.Vector3()));
  return pts;
}

const maxDist = (a: THREE.Vector3[], b: THREE.Vector3[]) => a.reduce((mx, p, i) => Math.max(mx, p.distanceTo(b[i])), 0);
const mirrorPoint = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];

/** IK-kohteet avainkehyksessä samoin kuin soitin ne tulkitsee (oikea puoli peilattuna). */
function targets(base: Pose, pose: Pose) {
  const p = { ...base, ...pose };
  const pair = (both?: Vec3, l?: Vec3, r?: Vec3) => [l ?? both, r ? mirrorPoint(r) : both ? mirrorPoint(both) : undefined];
  const [handL, handR] = pair(p.hands, p.handL, p.handR);
  const [footL, footR] = pair(p.feetAt, p.footAtL, p.footAtR);
  return { handL, handR, ankleL: footL, ankleR: footR };
}

/** Mittaa yhden animaation. `mirror` tarkistaa toispuolisen venytyksen oikean puolen. */
export function auditAnimation(anim: ExerciseAnimation, mirror = false): AnimationAudit {
  const m = createMannequin();
  try {
    const player = new AnimationPlayer(m, anim, { mirror });
    const box = new THREE.Box3();
    let lowestY = Infinity;
    let maxSpeed = 0;
    let footSlide = 0;
    let prev: THREE.Vector3[] | null = null;
    let firstFeet: THREE.Vector3[] | null = null;
    let first: THREE.Vector3[] = [];
    const dt = anim.duration / SAMPLES;
    for (let i = 0; i <= SAMPLES; i++) {
      player.setPhase(i / SAMPLES);
      const pts = points(m);
      lowestY = Math.min(lowestY, box.setFromObject(m.root, true).min.y);
      if (prev) maxSpeed = Math.max(maxSpeed, maxDist(prev, pts) / dt);
      else first = pts;
      // Jalkaterät ovat listan kaksi viimeistä pistettä.
      const feet = pts.slice(-2).map((p) => new THREE.Vector3(p.x, 0, p.z));
      if (anim.feet || anim.pinFeet) {
        firstFeet ??= feet;
        footSlide = Math.max(footSlide, maxDist(firstFeet, feet));
      }
      prev = pts;
    }
    const loopGap = maxDist(first, prev!);

    let ikMiss = 0;
    const base = anim.base ?? {};
    for (const k of anim.keys) {
      player.setPhase(k.t);
      m.root.updateMatrixWorld(true);
      for (const [site, target] of Object.entries(targets(base, k.pose))) {
        if (!target) continue;
        // Peilattuna vasemman puolen kohde siirtyy oikealle puolelle ja päinvastoin.
        const s = (mirror ? site.slice(0, -1) + (site.endsWith("L") ? "R" : "L") : site) as keyof Mannequin["sites"];
        const at = m.sites[s].getWorldPosition(new THREE.Vector3());
        ikMiss = Math.max(ikMiss, at.distanceTo(new THREE.Vector3(...(mirror ? mirrorPoint(target) : target))));
      }
    }
    return { lowestY, loopGap, footSlide, ikMiss, maxSpeed };
  } finally {
    m.dispose();
  }
}
