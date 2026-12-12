import * as THREE from "three";
import type { Mannequin } from "./mannequin";
import type { BandEnd, ExerciseAnimation, Vec3 } from "./types";

const D2R = Math.PI / 180;

/** Välineet (tanko, käsipainot, penkki…), jotka seuraavat hahmon käsiä tai ovat paikallaan. */
export class Props {
  readonly group = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  private followers: (() => void)[] = [];
  private attached: THREE.Object3D[] = [];

  /** `mirrored`: animaatio toistetaan peilattuna, joten paikallaan olevat välineet peilataan myös. */
  constructor(m: Mannequin, anim: ExerciseAnimation, mirrored = false) {
    const metal = this.mat(0x9aa3ad, 0.35, 0.7);
    const plate = this.mat(0x24272c, 0.6, 0.2);
    const wood = this.mat(0x7a5a3c, 0.8, 0);
    const pad = this.mat(0x2f3a4a, 0.9, 0);
    const matColor = this.mat(0x3f7f68, 0.95, 0);
    const wallColor = this.mat(0xf3f1ec, 1, 0);
    const bandColor = this.mat(0xd8463b, 0.7, 0);
    const mx = (v: Vec3): Vec3 => (mirrored ? [-v[0], v[1], v[2]] : v);
    const my = (deg = 0) => (mirrored ? -deg : deg) * D2R;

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
        case "chair": {
          const { pos, rotY } = anim.chair ?? { pos: [0, 0.46, -0.05] as Vec3 };
          const [x, y, z] = mx(pos);
          const chair = new THREE.Group();
          chair.position.set(x, 0, z);
          chair.rotation.y = my(rotY);
          const seat = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.44, 0.04, 0.42)), wood);
          seat.position.y = y - 0.02;
          seat.castShadow = seat.receiveShadow = true;
          chair.add(seat);
          for (const sx of [-0.19, 0.19])
            for (const sz of [-0.18, 0.18]) {
              const leg = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.03, y - 0.04, 0.03)), wood);
              leg.position.set(sx, (y - 0.04) / 2, sz);
              leg.castShadow = true;
              chair.add(leg);
            }
          const back = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.42, 0.3, 0.03)), wood);
          back.position.set(0, y + 0.27, -0.2);
          back.castShadow = true;
          chair.add(back);
          for (const sx of [-0.19, 0.19]) {
            const post = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.03, 0.42, 0.03)), wood);
            post.position.set(sx, y + 0.21, -0.2);
            chair.add(post);
          }
          this.group.add(chair);
          break;
        }
        case "wall": {
          const { pos, rotY, door } = anim.wall ?? { pos: [0, 0, -0.6] as Vec3 };
          const [x, , z] = mx(pos);
          const wall = new THREE.Group();
          wall.position.set(x, 0, z);
          wall.rotation.y = my(rotY);
          const H = 2.3;
          // Seinä on hahmon takana tai edessä; ohut levy, jonka etupinta on z = 0.
          const piece = (w: number, cx: number) => {
            const b = new THREE.Mesh(this.geo(new THREE.BoxGeometry(w, H, 0.12)), wallColor);
            b.position.set(cx, H / 2, -0.06);
            b.castShadow = b.receiveShadow = true;
            wall.add(b);
          };
          if (door) {
            const half = 0.42;
            piece(1.2, -half - 0.6);
            piece(1.2, half + 0.6);
            const lintel = new THREE.Mesh(this.geo(new THREE.BoxGeometry(2 * half, 0.25, 0.12)), wallColor);
            lintel.position.set(0, H - 0.125, -0.06);
            wall.add(lintel);
          } else piece(2.6, 0);
          this.group.add(wall);
          break;
        }
        case "band": {
          // Kiinteä kiinnityspiste (#44, esim. ovenkarmi): nauha kulkee siitä kumpaankin käteen.
          const anchor = anim.band?.anchor;
          if (anchor && anchor !== "feet") {
            const at = new THREE.Vector3(...mx(anchor));
            for (const hand of [handL, handR]) {
              const strand = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.008, 0.008, 1, 6)), bandColor);
              strand.castShadow = true;
              this.group.add(strand);
              const to = new THREE.Vector3();
              const up = new THREE.Vector3(0, 1, 0);
              this.followers.push(() => {
                hand.getWorldPosition(to);
                const dir = to.sub(at);
                strand.position.copy(at).addScaledVector(dir, 0.5);
                strand.scale.set(1, Math.max(0.01, dir.length()), 1);
                strand.quaternion.setFromUnitVectors(up, dir.normalize());
              });
            }
            const knot = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.05, 0.05, 0.05)), plate);
            knot.position.copy(at);
            this.group.add(knot);
            break;
          }
          // Jalkojen alta (#44) kumpaankin käteen, muuten bandEnds tai käsien välissä
          const defaultEnds: [BandEnd, BandEnd][] =
            anchor === "feet"
              ? [
                  ["footL", "handL"],
                  ["footR", "handR"],
                ]
              : [["handL", "handR"]];
          const ends = (anim.bandEnds ?? defaultEnds).map(
            ([a, b]) => [this.swap(a, mirrored), this.swap(b, mirrored)] as [BandEnd, BandEnd],
          );
          const site = (e: BandEnd, out: THREE.Vector3) => {
            if (e === "handL" || e === "handR") return m.sites[e].getWorldPosition(out);
            // Nauha kiertää jalkapäkiän alta: nilkasta hieman eteen ja alas
            const ankle = m.sites[e === "footL" ? "ankleL" : "ankleR"];
            return ankle.localToWorld(out.set(0, -0.06, 0.13));
          };
          const pA = new THREE.Vector3();
          const pB = new THREE.Vector3();
          const up = new THREE.Vector3(0, 1, 0);
          for (const [a, b] of ends) {
            const strip = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.008, 0.008, 1, 6)), bandColor);
            strip.castShadow = true;
            this.group.add(strip);
            this.followers.push(() => {
              site(a, pA);
              site(b, pB);
              const len = pA.distanceTo(pB);
              strip.position.copy(pA).add(pB).multiplyScalar(0.5);
              strip.scale.set(1, Math.max(len, 0.001), 1);
              strip.quaternion.setFromUnitVectors(up, pB.sub(pA).normalize());
            });
          }
          break;
        }
        case "mat": {
          const p = m.joints.pelvis.getWorldPosition(new THREE.Vector3());
          const mt = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.7, 0.012, 1.9)), matColor);
          mt.position.set(p.x, 0.006, p.z);
          // Kylkimakuulla vartalo on poikittain: käännä matto vartalon suuntaiseksi.
          const c = m.joints.chest.getWorldPosition(new THREE.Vector3()).sub(p);
          if (Math.abs(c.x) > Math.abs(c.z) + 0.05) mt.rotation.y = Math.PI / 2;
          mt.receiveShadow = true;
          this.group.add(mt);
          break;
        }
      }
    }
  }

  private swap(e: BandEnd, mirrored: boolean): BandEnd {
    if (!mirrored) return e;
    return (e.endsWith("L") ? e.slice(0, -1) + "R" : e.slice(0, -1) + "L") as BandEnd;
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
