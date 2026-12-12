import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createMannequin, type Segment } from "./mannequin";

/** Lihaskartan 3D-näkymä (#48): paikallaan seisova hahmo, jonka kehonosat väritetään. */
export class MuscleScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.05, 30);
  private controls: OrbitControls;
  private mannequin = createMannequin();
  private resizeObserver: ResizeObserver;
  private frame = 0;

  constructor(private container: HTMLElement) {
    // Läpinäkyvä tausta, jotta paneelin väri (vaalea/tumma tila) näkyy läpi
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8d9299, 2.0));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(1.5, 3, 3);
    this.scene.add(key);
    const back = new THREE.DirectionalLight(0xffffff, 1.0);
    back.position.set(-1.5, 2.5, -3);
    this.scene.add(back);

    // Kädet hieman sivuille, jotta olkapäät ja kyljet näkyvät
    const j = this.mannequin.joints;
    j.shoulderL.rotation.z = THREE.MathUtils.degToRad(18);
    j.shoulderR.rotation.z = THREE.MathUtils.degToRad(-18);
    j.hipL.rotation.z = THREE.MathUtils.degToRad(4);
    j.hipR.rotation.z = THREE.MathUtils.degToRad(-4);
    this.scene.add(this.mannequin.root);
    // Rinta-, selkä- ja pakaralevyt jäävät osin vartalon sisään; tuodaan ne pintaan, jotta väri näkyy
    this.mannequin.root.traverse((o) => {
      const seg = o.userData.segment as Segment | undefined;
      if (seg === "chestFront") {
        o.position.z = 0.07;
        o.scale.z = 0.6;
      } else if (seg === "back") {
        o.position.z = -0.065;
        o.scale.z = 0.6;
      } else if (seg === "glutes") {
        o.position.z = -0.06;
      }
    });

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.minDistance = 1.8;
    this.controls.maxDistance = 5;
    this.controls.minPolarAngle = Math.PI * 0.3;
    this.controls.maxPolarAngle = Math.PI * 0.6;
    this.controls.addEventListener("change", () => this.render());
    this.setSide("edesta");

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  /** Väritys kehonosittain; muut osat saavat värin `rest`. */
  setColors(colors: Partial<Record<Segment, number>>, rest: number) {
    this.mannequin.setColors(colors, rest);
    this.mannequin.root.traverse((o) => {
      const cover = o.userData.cover as Segment | undefined;
      if (cover && o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).color.setHex(colors[cover] ?? rest);
    });
    this.render();
  }

  setSide(side: "edesta" | "takaa") {
    const z = side === "edesta" ? 3.2 : -3.2;
    this.camera.position.set(z > 0 ? 0.6 : -0.6, 1.15, z);
    this.controls.target.set(0, 0.95, 0);
    this.controls.update();
    this.render();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.mannequin.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  private render() {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.renderer.render(this.scene, this.camera));
  }
}
