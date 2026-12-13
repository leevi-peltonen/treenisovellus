import { describe, expect, it } from "vitest";
import { EMPTY_PROFILE, calcTargets, type CompleteProfile } from "../diet/calc";
import { planDay, shoppingList } from "../diet/planner";
import { addDays } from "../training/dates";
import { toSharedList } from "./fromDiet";
import { ShareCodeError, codeFromText, decodeShoppingList, encodeShoppingList, shareUrl, type SharedList } from "./shareCode";

const profile: CompleteProfile = { ...EMPTY_PROFILE, sex: "mies", birthYear: 1996, heightCm: 180, weightKg: 80, activity: 1.55, goal: "yllapito" };

function weekList(meals: 3 | 4 | 5, style: "kaikkiruokainen" | "kasvis", batch = false): SharedList {
  const t = calcTargets(profile, 2026);
  // Satsiruoat koko taloudelle (#121): pakkausmerkinnät pidentävät listaa.
  const ctx = batch ? { household: { members: [{ name: "Nainen", kcal: 2000 }], batch: "molemmat" as const }, base: t, choices: new Map() } : undefined;
  const plans = Array.from({ length: 7 }, (_, i) => planDay(addDays("2026-12-14", i), t, meals, style, {}, undefined, ctx));
  return toSharedList("2026-12-14", shoppingList(plans));
}

describe("ostoslistan siirtokoodi", () => {
  it("säilyttää listan edestakaisin", async () => {
    const list = weekList(4, "kaikkiruokainen");
    expect(list.items.length).toBeGreaterThan(10);
    const back = await decodeShoppingList(await encodeShoppingList(list));
    expect(back).toEqual(list);
  });

  it("ääkköset ja erikoismerkit säilyvät", async () => {
    const list: SharedList = { week: "2026-12-14", groups: ["Hedelmät ja marjat"], items: [{ name: "Päärynä & mustikka \"luomu\"", amount: "1,5 kg", group: 0 }] };
    expect(await decodeShoppingList(await encodeShoppingList(list))).toEqual(list);
  });

  it("7 päivän linkki mahtuu näytöltä luettavaan QR-koodiin", async () => {
    for (const meals of [3, 4, 5] as const)
      for (const style of ["kaikkiruokainen", "kasvis"] as const)
        for (const batch of [false, true]) {
          const url = shareUrl(await encodeShoppingList(weekList(meals, style, batch)));
          expect(url.length, `${meals} ${style} ${batch}`).toBeLessThan(1200);
        }
  });

  it("versio 2 kuljettaa ruoan tunnisteen ja grammat; sovelluksen ruoan määrä lasketaan puhelimessa", async () => {
    const list: SharedList = {
      week: "2026-12-14",
      groups: ["Liha"],
      items: [
        { name: "Naudan jauheliha 10 %, kypsä", amount: "2 × rasia 400 g", group: 0, foodKey: "jauheliha", grams: 560 },
        { name: "Oma proteiinijuoma", amount: "500 g", group: 0, foodKey: "oma-12", grams: 500 },
      ],
    };
    expect(await decodeShoppingList(await encodeShoppingList(list))).toEqual(list);
    const week = weekList(4, "kaikkiruokainen");
    expect(week.items.every((i) => i.foodKey && Number.isInteger(i.grams))).toBe(true);
  });

  it("puhelin avaa yhä version 1 listan", async () => {
    // Version 1 koodi rakennetaan käsin samalla pakkauksella kuin vanha työpöytäsovellus.
    const wire = JSON.stringify({ v: 1, w: "2026-12-14", c: ["Kasvikset"], i: [["Porkkana", "5 kpl (300 g)", 0]] });
    const stream = new Blob([new TextEncoder().encode(wire)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    const code = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(await decodeShoppingList(code)).toEqual({ week: "2026-12-14", groups: ["Kasvikset"], items: [{ name: "Porkkana", amount: "5 kpl (300 g)", group: 0 }] });
  });

  it("rikkinäinen koodi antaa virheen", async () => {
    await expect(decodeShoppingList("eitoimi")).rejects.toBeInstanceOf(ShareCodeError);
    const code = await encodeShoppingList(weekList(4, "kaikkiruokainen"));
    await expect(decodeShoppingList(code.slice(0, code.length / 2))).rejects.toBeInstanceOf(ShareCodeError);
  });

  it("väärän muotoinen sisältö antaa virheen", async () => {
    const bad = { week: "2026-12-14", groups: ["A"], items: [{ name: "x", amount: "1", group: 5 }] };
    await expect(decodeShoppingList(await encodeShoppingList(bad))).rejects.toThrow("ei ole ostoslista");
  });

  it("poimii koodin linkistä tai pelkästä koodista", () => {
    expect(codeFromText(shareUrl("abcDEF12_-"))).toBe("abcDEF12_-");
    expect(codeFromText("  abcDEF12_-\n")).toBe("abcDEF12_-");
    expect(codeFromText("https://example.com/")).toBeNull();
    expect(codeFromText("")).toBeNull();
  });
});
