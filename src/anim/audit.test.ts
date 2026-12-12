import { describe, expect, it } from "vitest";
import { ANIMATIONS } from "./animations";
import { STRETCH_ANIMATIONS } from "./stretchAnimations";
import { auditAnimation, AUDIT_LIMITS, type AnimationAudit } from "./audit";
import { EXERCISES } from "../data/exercises";
import { STRETCHES } from "../data/stretches";

type Metric = keyof AnimationAudit;

/**
 * Tunnetut virheet, jotka automaattitarkistus löysi ensimmäisellä ajolla (#93). Korjaukset: #95.
 * Kun animaatio korjataan, poista se listalta: testi huomauttaa, jos merkintä on turha.
 * Uusi animaatio ei saa tulla listalle.
 */
const KNOWN_ISSUES: Record<string, Metric[]> = {
  "maastaveto": ["ikMiss"],
  "romanialainen": ["ikMiss"],
  "pohjenousu": ["footSlide"],
  "punnerrus": ["lowestY"],
  "kulmasoutu": ["ikMiss"],
  "superman": ["lowestY"],
  "lankku": ["lowestY"],
  "vuorikiipeilija": ["lowestY"],
  "burpee": ["lowestY", "maxSpeed"],
  "kahvakuula": ["ikMiss"],
  "nauhasoutu": ["ikMiss"],
  "pallof-punnerrus": ["ikMiss"],
  "nauhaojentaja": ["ikMiss"],
  "bulgarialainen-askelkyykky": ["footSlide"],
  "yhden-kaden-soutu": ["ikMiss"],
  "kasipainomaastaveto": ["ikMiss"],
  "lattiapunnerrus": ["lowestY", "ikMiss"],
  "sohvavenytys": ["ikMiss"],
  "etureiden-venytys-seisten": ["lowestY", "ikMiss", "maxSpeed"],
  "pakaravenytys-selinmakuulla": ["ikMiss", "maxSpeed"],
  "kyyhkyasento": ["lowestY", "ikMiss"],
  "perhosvenytys": ["lowestY", "ikMiss", "maxSpeed"],
  "lapsen-asento": ["lowestY"],
  "kissa-lehma": ["ikMiss"],
  "jalan-heilautus": ["lowestY"],
  "avautuva-kirja": ["lowestY", "ikMiss"],
  "ranteiden-venytys": ["maxSpeed"],
  "pakaravenytys-tuolilla": ["lowestY", "maxSpeed"],
  "testi-thomas": ["lowestY", "ikMiss"],
  "testi-seina": ["maxSpeed"],
};

const ALL = { ...ANIMATIONS, ...STRETCH_ANIMATIONS };
const over = (m: Metric, a: AnimationAudit) => (m === "lowestY" ? a[m] < AUDIT_LIMITS[m] : a[m] > AUDIT_LIMITS[m]);

describe("animaatioiden automaattitarkistus", () => {
  for (const [key, anim] of Object.entries(ALL)) {
    // Toispuolisista venytyksistä tarkistetaan myös peilattu oikea puoli.
    const sides = key in STRETCH_ANIMATIONS ? [false, true] : [false];
    it(key, () => {
      const failing = new Set<Metric>();
      for (const mirror of sides) {
        const a = auditAnimation(anim, mirror);
        expect(Object.values(a).every(Number.isFinite)).toBe(true);
        // Toisto alkaa ja päättyy samaan asentoon aina, myös tunnetuissa virheissä.
        expect(a.loopGap).toBeLessThanOrEqual(AUDIT_LIMITS.loopGap);
        for (const m of Object.keys(a) as Metric[]) if (over(m, a)) failing.add(m);
      }
      expect([...failing].sort()).toEqual([...(KNOWN_ISSUES[key] ?? [])].sort());
    });
  }

  it("tunnetut virheet viittaavat olemassa oleviin animaatioihin", () => {
    for (const key of Object.keys(KNOWN_ISSUES)) expect(ALL).toHaveProperty([key]);
  });

  it("jokaisella liikkeellä ja venytyksellä on animaatio", () => {
    for (const e of EXERCISES) expect(ANIMATIONS, e.slug).toHaveProperty([e.animation]);
    for (const s of STRETCHES) expect(STRETCH_ANIMATIONS, s.slug).toHaveProperty([s.animation]);
  });
});
