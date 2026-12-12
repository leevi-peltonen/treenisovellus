import { describe, expect, it } from "vitest";
import { autoZoom, stepZoom } from "./zoom";

describe("näkymän koko", () => {
  it("suurentaa vain todella leveässä ikkunassa", () => {
    expect(autoZoom(1366)).toBe(1);
    expect(autoZoom(1920)).toBe(1);
    // 2560 px Windowsin 125 %:lla näkyy WebViewille 2048 px:nä: ei tuplasuurennusta.
    expect(autoZoom(2048)).toBe(1);
    expect(autoZoom(2560)).toBe(1.25);
    expect(autoZoom(3440)).toBe(1.25);
  });

  it("Ctrl + / Ctrl − liikkuu portaiden välillä", () => {
    expect(stepZoom(1, 1)).toBe(1.1);
    expect(stepZoom(1.25, 1)).toBe(1.5);
    expect(stepZoom(1.5, 1)).toBe(1.5);
    expect(stepZoom(1.25, -1)).toBe(1.1);
    expect(stepZoom(1, -1)).toBe(1);
    // portaiden välissä oleva arvo: seuraava porras ylös tai alas
    expect(stepZoom(1.2, 1)).toBe(1.25);
    expect(stepZoom(1.2, -1)).toBe(1.1);
  });
});
