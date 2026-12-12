import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { STRETCHES, STRETCH_AREAS, formatDose } from "./stretches";
import { EXERCISES } from "./exercises";
import { STRETCH_ANIMATIONS } from "../anim/stretchAnimations";
import { ANIMATIONS } from "../anim/animations";
import { createMannequin } from "../anim/mannequin";
import { AnimationPlayer } from "../anim/player";
import { holdCycleSeconds, holdPose } from "../anim/hold";

describe("venytyspankki", () => {
  it("slugit ovat yksilöllisiä eivätkä törmää liikkeisiin", () => {
    const slugs = STRETCHES.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const exerciseSlugs = new Set(EXERCISES.map((e) => e.slug));
    expect(slugs.filter((s) => exerciseSlugs.has(s))).toEqual([]);
    expect(Object.keys(STRETCH_ANIMATIONS).filter((k) => k in ANIMATIONS)).toEqual([]);
  });

  it("jokaisella venytyksellä on animaatio, ohjeet ja vinkit", () => {
    for (const s of STRETCHES) {
      expect(STRETCH_ANIMATIONS[s.animation], s.slug).toBeDefined();
      expect(s.steps.length, s.slug).toBeGreaterThan(0);
      expect(s.tips.length, s.slug).toBeGreaterThan(0);
    }
  });

  it("staattisilla on pito sekunteina, muilla toistot", () => {
    for (const s of STRETCHES) {
      if (s.type === "staattinen") expect("seconds" in s.dose, s.slug).toBe(true);
      else expect("reps" in s.dose, s.slug).toBe(true);
    }
  });

  it("jokaiselle kohdealueelle löytyy venytys", () => {
    for (const a of STRETCH_AREAS) expect(STRETCHES.some((s) => s.area === a || s.alsoAreas?.includes(a)), a).toBe(true);
  });

  it("muotoilee pidon", () => {
    expect(formatDose({ sides: "molemmat" }, { seconds: 30 })).toBe("30 s / puoli");
    expect(formatDose({ sides: "keskellä" }, { reps: 10 })).toBe("10 toistoa");
  });
});

describe("pitoanimaatio", () => {
  const anim = STRETCH_ANIMATIONS["lonkankoukistajan-venytys"];

  it("pidon pituus tulee kutsujalta", () => {
    const [from, to] = anim.hold!;
    const moving = anim.duration * (1 - (to - from));
    expect(holdCycleSeconds(anim, 30)).toBeCloseTo(moving + 30);
    expect(holdCycleSeconds(anim, 45)).toBeCloseTo(moving + 45);
  });

  it("vaiheet: sisään, pito hengittäen, paluu", () => {
    const [from, to] = anim.hold!;
    expect(holdPose(anim, 0, 30).phase).toBe(0);
    const mid = holdPose(anim, from * anim.duration + 15, 30);
    expect(mid.phase).toBeGreaterThanOrEqual(from);
    expect(mid.phase).toBeLessThanOrEqual(to);
    expect(holdPose(anim, from * anim.duration + 2.5, 30).breath).toBeGreaterThan(0.5);
    expect(holdPose(anim, anim.duration + 30, 30).phase).toBeCloseTo(1);
  });

  it("siirtymäaika voi venyttää sisääntulon", () => {
    const [from] = anim.hold!;
    expect(holdPose(anim, 2.5, 30, 5).phase).toBeCloseTo(from / 2);
  });
});

describe("peilaus", () => {
  it("oikea puoli on vasemman peilikuva", () => {
    const anim = STRETCH_ANIMATIONS["lonkankoukistajan-venytys"];
    const pos = (mirror: boolean, site: "ankleL" | "ankleR" | "handL" | "handR") => {
      const m = createMannequin();
      new AnimationPlayer(m, anim, { mirror }).setPhase(0.5);
      m.root.updateMatrixWorld(true);
      const v = m.sites[site].getWorldPosition(new THREE.Vector3());
      m.dispose();
      return v;
    };
    for (const [a, b] of [
      ["ankleL", "ankleR"],
      ["handL", "handR"],
    ] as const) {
      const left = pos(false, a);
      const right = pos(true, b);
      expect(right.x).toBeCloseTo(-left.x, 3);
      expect(right.y).toBeCloseTo(left.y, 3);
      expect(right.z).toBeCloseTo(left.z, 3);
    }
  });

  it("naulatut polvet ja jalkaterät ylettyvät kohteeseensa", () => {
    const misses: string[] = [];
    const m = createMannequin();
    for (const [key, anim] of Object.entries(STRETCH_ANIMATIONS)) {
      const player = new AnimationPlayer(m, anim);
      for (const k of anim.keys) {
        const pose = { ...anim.base, ...k.pose };
        player.setPhase(k.t);
        m.root.updateMatrixWorld(true);
        const check = (label: string, target: [number, number, number] | undefined, obj: THREE.Object3D, flip: boolean) => {
          if (!target) return;
          const t = new THREE.Vector3(flip ? -target[0] : target[0], target[1], target[2]);
          const d = obj.getWorldPosition(new THREE.Vector3()).distanceTo(t);
          if (d > 0.02) misses.push(`${key} t=${k.t} ${label} ${d.toFixed(3)}`);
        };
        check("polvi V", pose.kneeAtL ?? pose.kneesAt, m.joints.kneeL, false);
        check("polvi O", pose.kneeAtR ?? pose.kneesAt, m.joints.kneeR, true);
        check("jalka V", pose.footAtL ?? pose.feetAt, m.joints.ankleL, false);
        check("jalka O", pose.footAtR ?? pose.feetAt, m.joints.ankleR, true);
      }
    }
    m.dispose();
    expect(misses).toEqual([]);
  });
});
