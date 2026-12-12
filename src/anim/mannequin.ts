import * as THREE from "three";

/**
 * Nivelletty 3D-hahmo. Jokainen nivel on oma Object3D, jonka alla roikkuu raajan
 * mesh, joten animointiin riittää nivelten kiertäminen (ei skinnausta).
 *
 * Koordinaatit: metrejä, +Y ylös, hahmo katsoo +Z-suuntaan, hahmon vasen puoli +X.
 * Lepoasennossa kädet ja jalat osoittavat suoraan alas (-Y).
 *
 * Kulmat (asteina, nivelen paikallisessa koordinaatistossa, XYZ-järjestys):
 *  - olkapää/lonkka X < 0: raaja eteen (fleksio), X > 0: taakse
 *  - kyynärpää X < 0: koukistus (kyynärvarsi nousee eteen)
 *  - polvi X > 0: koukistus (sääri taakse)
 *  - selkä/rinta X > 0: eteentaivutus
 *  - olkapää/lonkka Z: loitonnus sivulle (vasen +Z, oikea peilataan automaattisesti)
 */

export const DIM = {
  pelvisY: 1.0, // lantion keskipiste lepoasennossa
  hipX: 0.095,
  hipDrop: 0.05,
  thigh: 0.44,
  shin: 0.43,
  ankleY: 0.08,
  spine: 0.12, // lantio -> selkänivel
  chest: 0.22, // selkänivel -> rintanivel
  shoulderY: 0.24, // rintanivel -> olkapäät
  shoulderX: 0.19,
  neck: 0.27, // rintanivel -> kaulan tyvi
  upperArm: 0.3,
  forearm: 0.27,
  hand: 0.09,
} as const;

export const JOINTS = [
  "pelvis",
  "spine",
  "chest",
  "neck",
  "shoulderL",
  "shoulderR",
  "elbowL",
  "elbowR",
  "wristL",
  "wristR",
  "hipL",
  "hipR",
  "kneeL",
  "kneeR",
  "ankleL",
  "ankleR",
] as const;

export type JointName = (typeof JOINTS)[number];

/** Kehon osat, jotka voidaan korostaa kohdelihasten värillä. */
export type Segment =
  | "torsoLower"
  | "torsoUpper"
  | "head"
  | "upperArms"
  | "forearms"
  | "thighs"
  | "shins"
  | "glutes"
  | "back"
  | "abs"
  | "chestFront"
  | "shoulders";

export interface Mannequin {
  root: THREE.Group;
  joints: Record<JointName, THREE.Object3D>;
  /** Pisteet, joita animaatio voi "naulata" paikoilleen (esim. jalkaterät lattiaan). */
  sites: Record<"ankleL" | "ankleR" | "handL" | "handR", THREE.Object3D>;
  setHighlight(segments: readonly Segment[]): void;
  /** Värittää kehon osat vapaasti (lihaskartta). Osat, joita ei mainita, saavat värin `rest`. */
  setColors(colors: Partial<Record<Segment, number>>, rest: number): void;
  dispose(): void;
}

const COLORS = {
  skin: 0xd9a77f,
  shirt: 0x46566b,
  shorts: 0x2d3440,
  shoes: 0x22262c,
  highlight: 0xe0623a,
};

export function createMannequin(): Mannequin {
  const disposables: { dispose(): void }[] = [];
  const segmentMeshes = new Map<Segment, THREE.Mesh[]>();
  const baseColor = new Map<THREE.Mesh, number>();

  const mat = (color: number) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, flatShading: true });
    disposables.push(m);
    return m;
  };

  /** Kapseli, joka alkaa nivelestä ja jatkuu `length` verran suuntaan `dir`. */
  const capsule = (
    parent: THREE.Object3D,
    r: number,
    length: number,
    color: number,
    segment: Segment | null,
    dir: 1 | -1 = -1,
    scale: [number, number, number] = [1, 1, 1],
  ) => {
    const geo = new THREE.CapsuleGeometry(r, Math.max(length - 2 * r, 0.001), 4, 10);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat(color));
    mesh.position.y = (dir * length) / 2;
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    parent.add(mesh);
    if (segment) register(segment, mesh, color);
    return mesh;
  };

  const register = (segment: Segment, mesh: THREE.Mesh, color: number) => {
    if (!segmentMeshes.has(segment)) segmentMeshes.set(segment, []);
    segmentMeshes.get(segment)!.push(mesh);
    baseColor.set(mesh, color);
    mesh.userData.segment = segment;
  };

  const joint = (name: string, parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const o = new THREE.Object3D();
    o.name = name;
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };

  const root = new THREE.Group();
  root.name = "mannequin";

  // --- Lantio ja vartalo
  const pelvis = joint("pelvis", root, 0, DIM.pelvisY);
  const hips = capsule(pelvis, 0.13, 0.2, COLORS.shorts, "torsoLower", 1, [1.15, 1, 0.75]);
  hips.position.y = 0.0;
  const glutes = capsule(pelvis, 0.09, 0.18, COLORS.shorts, "glutes", 1, [1.5, 1, 0.7]);
  glutes.position.set(0, -0.01, -0.04);

  const spine = joint("spine", pelvis, 0, DIM.spine);
  const abs = capsule(spine, 0.125, 0.24, COLORS.shirt, "abs", 1, [1.1, 1, 0.72]);
  abs.position.y = 0.1;

  const chest = joint("chest", spine, 0, DIM.chest);
  const torso = capsule(chest, 0.15, 0.3, COLORS.shirt, "torsoUpper", 1, [1.2, 1, 0.68]);
  torso.position.y = 0.12;
  // Rinta- ja selkälihasten "levyt" korostusta varten
  const chestFront = capsule(chest, 0.08, 0.22, COLORS.shirt, "chestFront", 1, [1.9, 0.8, 0.45]);
  chestFront.position.set(0, 0.16, 0.055);
  chestFront.rotation.z = Math.PI / 2;
  const back = capsule(chest, 0.09, 0.3, COLORS.shirt, "back", 1, [1.6, 1, 0.45]);
  back.position.set(0, 0.11, -0.05);

  const neck = joint("neck", chest, 0, DIM.neck);
  capsule(neck, 0.045, 0.1, COLORS.skin, null, 1);
  const headGeo = new THREE.SphereGeometry(0.105, 12, 10);
  disposables.push(headGeo);
  const head = new THREE.Mesh(headGeo, mat(COLORS.skin));
  head.scale.set(0.9, 1.1, 1);
  head.position.set(0, 0.17, 0.01);
  head.castShadow = true;
  neck.add(head);
  register("head", head, COLORS.skin);
  // Nenä kertoo katsojalle, mihin suuntaan hahmo katsoo
  const noseGeo = new THREE.ConeGeometry(0.02, 0.05, 6);
  disposables.push(noseGeo);
  const nose = new THREE.Mesh(noseGeo, mat(COLORS.skin));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.16, 0.115);
  neck.add(nose);

  // --- Kädet
  const sites = {} as Mannequin["sites"];
  const arm = (side: "L" | "R") => {
    const s = side === "L" ? 1 : -1;
    const shoulder = joint(`shoulder${side}`, chest, s * DIM.shoulderX, DIM.shoulderY);
    const delt = capsule(shoulder, 0.062, 0.14, COLORS.shirt, "shoulders");
    delt.position.y = -0.03;
    capsule(shoulder, 0.052, DIM.upperArm, COLORS.skin, "upperArms");
    const elbow = joint(`elbow${side}`, shoulder, 0, -DIM.upperArm);
    capsule(elbow, 0.044, DIM.forearm, COLORS.skin, "forearms");
    const wrist = joint(`wrist${side}`, elbow, 0, -DIM.forearm);
    capsule(wrist, 0.04, DIM.hand, COLORS.skin, null, -1, [1, 1, 0.6]);
    const grip = joint(`hand${side}`, wrist, 0, -0.05);
    sites[`hand${side}`] = grip;
    return { shoulder, elbow, wrist };
  };
  const armL = arm("L");
  const armR = arm("R");

  // --- Jalat
  const leg = (side: "L" | "R") => {
    const s = side === "L" ? 1 : -1;
    const hip = joint(`hip${side}`, pelvis, s * DIM.hipX, -DIM.hipDrop);
    capsule(hip, 0.08, DIM.thigh, COLORS.skin, "thighs");
    const shorts = capsule(hip, 0.088, 0.2, COLORS.shorts, null);
    shorts.position.y = -0.09;
    // Lihaskartta värittää shortsit reisien mukaan, koska ne peittävät reiden yläosan
    shorts.userData.cover = "thighs";
    const knee = joint(`knee${side}`, hip, 0, -DIM.thigh);
    capsule(knee, 0.06, DIM.shin, COLORS.skin, "shins");
    const ankle = joint(`ankle${side}`, knee, 0, -DIM.shin);
    const footGeo = new THREE.BoxGeometry(0.1, 0.08, 0.25);
    disposables.push(footGeo);
    const foot = new THREE.Mesh(footGeo, mat(COLORS.shoes));
    foot.position.set(0, -0.04, 0.06);
    foot.castShadow = true;
    ankle.add(foot);
    sites[`ankle${side}`] = ankle;
    return { hip, knee, ankle };
  };
  const legL = leg("L");
  const legR = leg("R");

  const joints: Record<JointName, THREE.Object3D> = {
    pelvis,
    spine,
    chest,
    neck,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    wristL: armL.wrist,
    wristR: armR.wrist,
    hipL: legL.hip,
    hipR: legR.hip,
    kneeL: legL.knee,
    kneeR: legR.knee,
    ankleL: legL.ankle,
    ankleR: legR.ankle,
  };

  const setHighlight = (segments: readonly Segment[]) => {
    const on = new Set(segments);
    for (const [seg, meshes] of segmentMeshes) {
      for (const m of meshes) {
        const material = m.material as THREE.MeshStandardMaterial;
        material.color.setHex(on.has(seg) ? COLORS.highlight : baseColor.get(m)!);
      }
    }
  };

  const setColors = (colors: Partial<Record<Segment, number>>, rest: number) => {
    for (const [seg, meshes] of segmentMeshes) {
      for (const m of meshes) (m.material as THREE.MeshStandardMaterial).color.setHex(colors[seg] ?? rest);
    }
  };

  return {
    root,
    joints,
    sites,
    setHighlight,
    setColors,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
