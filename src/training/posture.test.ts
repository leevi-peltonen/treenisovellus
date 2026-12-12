import { describe, expect, it } from "vitest";
import { POSTURE_CORE, POSTURE_HIP, postureBlock, resolvePosture } from "./posture";
import { fitToBudget } from "./adjust";

const HOME = ["Käsipainot", "Kahvakuula", "Kuminauha"];

describe("ryhtiosio (#87)", () => {
  it("antaa yhden keskivartalo- ja yhden pakaraliikkeen", () => {
    const block = postureBlock(0, HOME, ["kyykky"], "aloittelija");
    expect(block).toHaveLength(2);
    expect(POSTURE_CORE).toContain(block[0].slug);
    expect(POSTURE_HIP).toContain(block[1].slug);
    expect(block.every((b) => b.sets === 2 && b.weightKg === null)).toBe(true);
  });

  it("vaihtaa liikkeitä eri treenipäivinä", () => {
    const days = [0, 1, 2, 3].map((d) => postureBlock(d, HOME, [], "keskitaso").map((b) => b.slug).join("+"));
    expect(new Set(days).size).toBe(4);
  });

  it("ohittaa päivän ohjelmassa jo olevat ja vältettävät liikkeet", () => {
    const block = postureBlock(0, HOME, ["kuollut-karpanen"], "keskitaso", ["pakaranosto"]);
    expect(block.map((b) => b.slug)).not.toContain("kuollut-karpanen");
    expect(block.map((b) => b.slug)).not.toContain("pakaranosto");
    expect(block).toHaveLength(2);
  });

  it("ei ehdota kuminauhaliikettä ilman kuminauhaa", () => {
    for (let d = 0; d < 8; d++) {
      const slugs = postureBlock(d, [], [], null).map((b) => b.slug);
      expect(slugs).not.toContain("sivuaskeleet-nauhalla");
      expect(slugs).not.toContain("pallof-punnerrus");
    }
  });

  it("kylkilankku mitataan sekunteina", () => {
    const block = postureBlock(POSTURE_CORE.indexOf("kylkilankku"), HOME, [], "aloittelija");
    expect(block[0].slug).toBe("kylkilankku");
    expect(block[0].repsMax).toBeGreaterThanOrEqual(30);
  });

  it("automaattitila seuraa liikkuvuustestiä", () => {
    expect(resolvePosture("auto", true)).toBe(true);
    expect(resolvePosture("auto", false)).toBe(false);
    expect(resolvePosture("on", false)).toBe(true);
    expect(resolvePosture("off", true)).toBe(false);
  });

  it("aikabudjetti karsii ryhtiosion vasta muiden apuliikkeiden jälkeen", () => {
    const ex = (slug: string, sets = 3) => ({ slug, sets, repsMin: 8, repsMax: 12, restSec: 90 });
    const items = [ex("goblet-kyykky"), ex("lattiapunnerrus"), ex("hauiskaanto"), ex("vasarakaanto"), ex("kuollut-karpanen", 2), ex("simpukka", 2)];
    const short = fitToBudget(items, 20, 2).items.map((i) => i.slug);
    expect(short).toContain("kuollut-karpanen");
    expect(short).not.toContain("vasarakaanto");
    // Ilman suojausta loppu karsitaan ensin.
    expect(fitToBudget(items, 20).items.map((i) => i.slug)).not.toContain("simpukka");
  });
});
