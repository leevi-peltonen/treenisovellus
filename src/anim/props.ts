import * as THREE from "three";
import type { Mannequin } from "./mannequin";
import type { ExerciseAnimation } from "./types";

/** Välineet (tanko, käsipainot, penkki…), jotka seuraavat hahmon käsiä tai ovat paikallaan. */
export class Props {
  readonly group = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  private followers: (() => void)[] = [];
  private attached: THREE.Object3D[] = [];

  constructor(m: Mannequin, anim: ExerciseAnimation) {
    const metal = this.mat(0x9aa3ad, 0.35, 0.7);
    const plate = this.mat(0x24272c, 0.6, 0.2);
    const wood = this.mat(0x7a5a3c, 0.8, 0);
    const pad = this.mat(0x2f3a4a, 0.9, 0);
    const matColor = this.mat(0x3f7f68, 0.95, 0);

    const handL = m.sites.handL;
    const handR = m.sites.handR;
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const handMid = (out: THREE.Vector3) =>
      out.copy(handL.getWorldPosition(tmpA)).add(handR.getWorldPosition(tmpB)).multiplyScalar(0.5);

    for (const kind of anim.props ?? []) {
      switch (kind) {
        case "barbell": {
          const bar = new THREE.Group();
          bar.add(this.cyl(0.014, 1.8, metal, "x"));
          for (const s of [-1, 1]) {
            const p = this.cyl(0.2, 0.05, plate, "x");
            p.position.x = s * 0.66;
            bar.add(p);
            const p2 = this.cyl(0.16, 0.04, plate, "x");
            p2.position.x = s * 0.71;
            bar.add(p2);
          }
          this.group.add(bar);
          this.followers.push(() => handMid(bar.position));
          break;
        }
        case "dumbbells": {
          for (const hand of [handL, handR]) {
            const db = new THREE.Group();
            db.add(this.cyl(0.016, 0.3, metal, "x"));
            for (const s of [-1, 1]) {
              const p = this.cyl(0.065, 0.06, plate, "x");
              p.position.x = s * 0.11;
              db.add(p);
            }
            hand.add(db);
            this.attached.push(db);
          }
          break;
        }
        case "kettlebell": {
          const kb = new THREE.Group();
          const ball = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.11, 14, 10)), plate);
          ball.position.y = -0.15;
          ball.castShadow = true;
          kb.add(ball);
          const handle = new THREE.Mesh(this.geo(new THREE.TorusGeometry(0.06, 0.012, 6, 16, Math.PI)), plate);
          handle.position.y = -0.06;
          handle.rotation.z = Math.PI;
          kb.add(handle);
          this.group.add(kb);
          // Kahvakuula roikkuu käsien välissä kättä kohti suunnattuna
          const wrist = m.joints.wristL;
          this.followers.push(() => {
            handMid(kb.position);
            wrist.getWorldQuaternion(kb.quaternion);
          });
          break;
        }
        case "bench": {
          const [x, y, z] = anim.bench ?? [0, 0.44, -0.35];
          const top = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.3, 0.07, 1.2)), pad);
          top.position.set(x, y - 0.035, z);
          top.castShadow = top.receiveShadow = true;
          this.group.add(top);
          for (const dz of [-0.45, 0.45]) {
            const leg = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.24, y - 0.07, 0.06)), metal);
            leg.position.set(x, (y - 0.07) / 2, z + dz);
            this.group.add(leg);
          }
          break;
        }
        case "pullupBar": {
          const c = handMid(new THREE.Vector3());
          const bar = this.cyl(0.018, 1.4, metal, "x");
          bar.position.copy(c);
          this.group.add(bar);
          for (const s of [-1, 1]) {
            const post = this.cyl(0.03, c.y, wood, "y");
            post.position.set(c.x + s * 0.7, c.y / 2, c.z);
            this.group.add(post);
          }
          break;
        }
        case "dipBars": {
          for (const hand of [handL, handR]) {
            const c = hand.getWorldPosition(new THREE.Vector3());
            const bar = this.cyl(0.02, 0.7, metal, "z");
            bar.position.copy(c);
            bar.position.y -= 0.02;
            this.group.add(bar);
            for (const dz of [-0.3, 0.3]) {
              const post = this.cyl(0.025, c.y, metal, "y");
              post.position.set(c.x, c.y / 2, c.z + dz);
              this.group.add(post);
            }
          }
          break;
        }
        case "mat": {
          const p = m.joints.pelvis.getWorldPosition(new THREE.Vector3());
          const mt = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.7, 0.012, 1.9)), matColor);
          mt.position.set(p.x, 0.006, p.z);
          mt.receiveShadow = true;
          this.group.add(mt);
          break;
        }
      }
    }
  }

  /** Päivitä käsiä seuraavat välineet (kutsutaan joka ruudulla asennon jälkeen). */
  update() {
    for (const f of this.followers) f();
  }

  dispose() {
    for (const a of this.attached) a.removeFromParent();
    this.group.removeFromParent();
    this.disposables.forEach((d) => d.dispose());
  }

  private mat(color: number, roughness: number, metalness: number) {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    this.disposables.push(m);
    return m;
  }

  private geo<G extends THREE.BufferGeometry>(g: G): G {
    this.disposables.push(g);
    return g;
  }

  private cyl(r: number, len: number, material: THREE.Material, axis: "x" | "y" | "z") {
    const mesh = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(r, r, len, 16)), material);
    if (axis === "x") mesh.rotation.z = Math.PI / 2;
    if (axis === "z") mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    return mesh;
  }
}
