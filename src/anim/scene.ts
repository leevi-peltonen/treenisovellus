import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createMannequin } from "./mannequin";
import { AnimationPlayer } from "./player";
import { Props } from "./props";
import { viewCamera, type CameraPose, type CameraView } from "./cameraViews";
import type { ExerciseAnimation } from "./types";

const DEFAULT_CAMERA: CameraPose = { pos: [2.4, 1.5, 2.6], target: [0, 0.85, 0] };

/** Taustan, lattian ja ruudukon värit vaaleassa ja tummassa tilassa (vastaavat App.css:n paneeleita). */
const THEMES = {
  light: { background: 0xe9ecef, floor: 0xd5d9de, gridCenter: 0xb7bcc3, grid: 0xc8ccd2 },
  dark: { background: 0x1f2226, floor: 0x2a2e33, gridCenter: 0x454b52, grid: 0x363b41 },
};

/** three.js-näkymä, joka toistaa yhtä liikeanimaatiota. */
export class ExerciseScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.05, 50);
  private controls: OrbitControls;
  private mannequin = createMannequin();
  private player: AnimationPlayer | null = null;
  private props: Props | null = null;
  private clock = new THREE.Clock();
  private phase = 0;
  private frame = 0;
  private resizeObserver: ResizeObserver;
  private disposables: { dispose(): void }[] = [];
  private background = new THREE.Color();
  private floorMat = new THREE.MeshStandardMaterial({ roughness: 1 });
  private grid: THREE.GridHelper | null = null;
  // Näkymä seuraa Windowsin vaaleaa/tummaa tilaa kuten muu käyttöliittymä.
  private darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  private onSchemeChange = () => this.applyTheme();

  playing = true;
  speed = 1;
  onPhase?: (phase: number) => void;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene.background = this.background;
    this.scene.fog = new THREE.Fog(0xffffff, 6, 14);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x8d9299, 1.6);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(2.5, 5, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -2.5;
    sun.shadow.camera.right = sun.shadow.camera.top = 2.5;
    this.scene.add(sun);

    const floorGeo = new THREE.CircleGeometry(6, 48);
    this.disposables.push(floorGeo, this.floorMat);
    const floor = new THREE.Mesh(floorGeo, this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.applyTheme();
    this.darkQuery.addEventListener("change", this.onSchemeChange);

    this.scene.add(this.mannequin.root);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.52;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 7;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.loop();
  }

  setAnimation(anim: ExerciseAnimation) {
    this.props?.dispose();
    this.player = new AnimationPlayer(this.mannequin, anim);
    this.phase = 0;
    this.player.setPhase(0);
    this.props = new Props(this.mannequin, anim);
    this.scene.add(this.props.group);
    this.mannequin.setHighlight(anim.highlight);
    this.resetCamera();
  }

  resetCamera() {
    this.placeCamera(this.baseCamera());
  }

  /** Siirtää kameran valmiiseen kuvakulmaan (edestä, sivulta tai takaa). */
  setView(view: CameraView) {
    this.placeCamera(viewCamera(view, this.baseCamera()));
  }

  private baseCamera(): CameraPose {
    return this.player?.anim.camera ?? DEFAULT_CAMERA;
  }

  private placeCamera(cam: CameraPose) {
    this.camera.position.set(...cam.pos);
    this.controls.target.set(...cam.target);
    this.controls.update();
  }

  /** Hyppää tiettyyn kohtaan toistoa (0–1), esim. kun käyttäjä vetää liukusäädintä. */
  seek(phase: number) {
    this.phase = phase;
    this.player?.setPhase(phase);
    this.props?.update();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.darkQuery.removeEventListener("change", this.onSchemeChange);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.props?.dispose();
    this.mannequin.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.grid?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private applyTheme() {
    const t = this.darkQuery.matches ? THEMES.dark : THEMES.light;
    this.background.setHex(t.background);
    this.scene.fog?.color.setHex(t.background);
    this.floorMat.color.setHex(t.floor);
    // GridHelperin värit ovat verteksiväreinä, joten ruudukko luodaan uudelleen.
    if (this.grid) {
      this.scene.remove(this.grid);
      this.grid.dispose();
    }
    this.grid = new THREE.GridHelper(6, 12, t.gridCenter, t.grid);
    this.grid.position.y = 0.001;
    this.scene.add(this.grid);
  }

  private resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (this.player && this.playing) {
      this.phase = (this.phase + (dt * this.speed) / this.player.anim.duration) % 1;
      this.player.setPhase(this.phase);
      this.props?.update();
      this.onPhase?.(this.phase);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };
}
