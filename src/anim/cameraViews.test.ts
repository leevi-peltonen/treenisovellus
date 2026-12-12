import { describe, expect, it } from "vitest";
import { CAMERA_VIEWS, viewCamera } from "./cameraViews";

const base = { pos: [3, 1.5, 4] as [number, number, number], target: [0, 1, -1] as [number, number, number] };

describe("viewCamera", () => {
  it("katsoo edestä +Z-suunnasta samalta etäisyydeltä ja korkeudelta", () => {
    const cam = viewCamera("front", base);
    expect(cam.target).toEqual([0, 1, -1]);
    expect(cam.pos[0]).toBeCloseTo(0);
    expect(cam.pos[1]).toBe(1.5);
    expect(cam.pos[2]).toBeCloseTo(-1 + Math.hypot(3, 5));
  });

  it("katsoo sivulta +X-suunnasta", () => {
    const cam = viewCamera("side", base);
    expect(cam.pos[0]).toBeCloseTo(Math.hypot(3, 5));
    expect(cam.pos[2]).toBeCloseTo(-1);
  });

  it("katsoo takaa -Z-suunnasta", () => {
    const cam = viewCamera("back", base);
    expect(cam.pos[0]).toBeCloseTo(0);
    expect(cam.pos[2]).toBeCloseTo(-1 - Math.hypot(3, 5));
  });

  it("tarjoaa kuvakulmat edestä, sivulta ja takaa", () => {
    expect(CAMERA_VIEWS.map((v) => v.label)).toEqual(["Edestä", "Sivulta", "Takaa"]);
  });
});
