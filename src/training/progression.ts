/**
 * Automaattinen progressio (tuplaprogressio):
 * - Kun kaikki sarjat menevät toistoalueen ylärajaan, paino nousee ja toistot palaavat alarajaan.
 * - Muuten paino pysyy ja tavoitteena on yksi toisto lisää per sarja.
 * - Jos alaraja jää kahdesti peräkkäin saavuttamatta samalla painolla, paino kevenee ~10 %.
 * - Kehonpainoliikkeissä toistot nousevat, aikaliikkeissä sekunnit.
 * - Jos omilla välineillä ei saa raskaampaa painoa (#37), progressio jatkuu toistoilla,
 *   sitten sarjoilla ja lopulta hitaammalla tempolla.
 */
import { metaFor, roundWeight } from "./meta";
import { availableWeights, nextWeightDown, nextWeightUp, type Inventory } from "./inventory";
import { deloadSets, deloadWeight, type BreakInfo } from "./adjust";
import { SLOW_TEMPO } from "./tempo";
import type { Feel } from "./prefs";

export interface LoggedSet {
  reps: number;
  weightKg: number | null;
}

export interface Target {
  sets: number;
  repsMin: number;
  repsMax: number;
  weightKg: number | null;
}

export type Advice = "aloitus" | "nosta" | "pida" | "kevenna" | "lisaa-toistoja" | "kevennys";

export interface Suggestion {
  /** Ehdotus jokaiselle sarjalle. */
  sets: LoggedSet[];
  advice: Advice;
  /** Lyhyt selitys käyttäjälle. */
  note: string;
  /** Ehdotettu tempo (#89), esim. "3-1-1-0", kun progressio jatkuu hitaammalla tempolla. */
  tempo?: string;
}

/** Tilanne, jossa ehdotus tehdään: välineet ym. Kaikki kentät ovat valinnaisia. */
export interface SuggestContext {
  inventory?: Inventory | null;
  /** Historian kertojen tiedot samassa järjestyksessä kuin `history`. */
  sessions?: SessionMeta[];
  /** Pitkä tauko treeneissä (#38). */
  breakInfo?: BreakInfo | null;
  /** Kevennysviikko (#39). */
  deload?: boolean;
  /** Huono päivä (#47): painot eivät nouse. */
  lowReadiness?: boolean;
  /** Kehon tavoite (#54): rasvanpudotuksessa paino pidetään, vaikka toistot jäisivät vajaaksi. */
  bodyGoal?: "pudotus" | "yllapito" | "massa" | null;
}

export interface SessionMeta {
  date: string;
  /** Treeni tehtiin aikabudjetilla lyhennettynä (#42): puuttuvat sarjat eivät estä nousua. */
  shortened?: boolean;
  /** Miltä liike tuntui (#45). */
  feel?: Feel;
}

/** Kuinka monta toistoa toistoalueen ylärajan yli mennään, kun paino ei voi enää nousta. */
export const capReps = (repsMax: number) => repsMax + Math.max(3, Math.round(repsMax * 0.5));
/** Kuinka monta sarjaa ohjelman sarjamäärän päälle lisätään, kun toistotkin ovat täynnä. */
export const EXTRA_SETS = 2;

const topWeight = (sets: LoggedSet[]) => Math.max(0, ...sets.map((s) => s.weightKg ?? 0));
const fmt = (kg: number) => `${String(kg).replace(".", ",")} kg`;

/**
 * @param target ohjelman tavoite
 * @param history aiemmat kerrat uusimmasta vanhimpaan, kunkin kerran sarjat järjestyksessä
 * @param ctx välineet ym. lisätiedot
 */
export function suggest(slug: string, target: Target, history: LoggedSet[][], ctx: SuggestContext = {}): Suggestion {
  const brk = afterBreak(slug, target, history, ctx);
  let s = brk ?? baseSuggest(slug, target, history, ctx);
  // Rasvanpudotuksessa (#54) voimaa ei ole tarkoitus kasvattaa vaan säilyttää: vajaat toistot eivät kevennä painoa.
  const lastW = history[0] ? topWeight(history[0]) : 0;
  if (!brk && ctx.bodyGoal === "pudotus" && s.advice === "kevenna" && lastW > 0)
    s = {
      sets: s.sets.map((x) => ({ reps: target.repsMin, weightKg: x.weightKg === null ? null : lastW })),
      advice: "pida",
      note: `Rasvanpudotus: paino pysyy ${fmt(lastW)}, vaikka toistot jäivät vajaaksi. Tavoite on säilyttää voima.`,
    };
  // Huonona päivänä (#47) paino ei nouse: pidetään edellisen kerran paino.
  const lastTop = history[0] ? topWeight(history[0]) : 0;
  if (ctx.lowReadiness && s.advice === "nosta" && lastTop > 0)
    s = {
      sets: s.sets.map((x) => ({ reps: x.reps, weightKg: lastTop })),
      advice: "pida",
      note: `Väsynyt päivä: paino pysyy ${fmt(lastTop)}, nosto siirtyy seuraavaan kertaan.`,
    };
  return ctx.deload ? applyDeload(slug, s, ctx.inventory) : s;
}

function baseSuggest(slug: string, target: Target, history: LoggedSet[][], ctx: SuggestContext): Suggestion {
  const m = metaFor(slug);
  const last = history[0];
  const inv = ctx.inventory ?? null;
  const weights = inv ? availableWeights(m.load, inv) : null;
  const range = (reps: number, weightKg: number | null, n = target.sets) => Array.from({ length: n }, () => ({ reps, weightKg }));

  if (!last || last.length === 0) {
    const start = target.weightKg && inv ? roundWeight(slug, target.weightKg, inv) : target.weightKg;
    return {
      sets: range(target.repsMin, start),
      advice: "aloitus",
      note:
        m.load === "kehonpaino"
          ? "Ensimmäinen kerta: tee niin monta kuin hyvällä tekniikalla menee."
          : target.weightKg
            ? "Arvioitu aloituspaino. Säädä, jos tuntuu liian kevyeltä tai raskaalta."
            : `Ensimmäinen kerta: valitse paino, jolla jaksat noin ${target.repsMax} toistoa.`,
    };
  }

  // Kehonpaino- ja aikaliikkeet: toistot/sekunnit nousevat.
  const feel = ctx.sessions?.[0]?.feel;
  if (m.load === "kehonpaino") {
    // Tuntuma (#45): kevyt = kaksinkertainen lisäys, raskas = sama tavoite uudelleen.
    const inc = (m.unit === "sekunnit" ? 5 : 1) * (feel === "kevyt" ? 2 : feel === "raskas" ? 0 : 1);
    const sets = Array.from({ length: target.sets }, (_, i) => {
      const prev = last[Math.min(i, last.length - 1)].reps;
      return { reps: Math.max(target.repsMin, prev + inc), weightKg: null };
    });
    return {
      sets,
      advice: inc > 0 ? "lisaa-toistoja" : "pida",
      note:
        feel === "raskas"
          ? "Tuntui viimeksi raskaalta: sama tavoite uudelleen."
          : m.unit === "sekunnit"
            ? `Yritä pitää ${inc} sekuntia pidempään kuin viimeksi.`
            : inc > 1
              ? `Tuntui viimeksi kevyeltä: yritä ${inc} toistoa enemmän.`
              : "Yritä tehdä yksi toisto enemmän kuin viimeksi.",
    };
  }

  const w = topWeight(last);
  // Seuraava paino ylöspäin: omista painoista, tai ilman varastoa askeleen verran.
  const up = (() => {
    if (w <= 0) return null;
    if (weights) return nextWeightUp(weights, w);
    const next = roundWeight(slug, w + m.step);
    return next > w ? next : w + m.step;
  })();
  const capped = w > 0 && up === null;
  const repTop = capped ? capReps(target.repsMax) : target.repsMax;
  const nSets = capped ? Math.max(target.sets, last.length) : target.sets;

  const atWeight = last.filter((s) => (s.weightKg ?? 0) >= w);
  // Lyhennetyssä treenissä tehtiin vähemmän sarjoja: puuttuva sarja ei estä nousua (#42).
  const required = ctx.sessions?.[0]?.shortened ? Math.min(target.sets, last.length) : target.sets;
  const allTop = atWeight.length >= required && atWeight.every((s) => s.reps >= target.repsMax);
  if (allTop && up !== null && feel === "raskas") {
    return {
      sets: range(target.repsMax, w),
      advice: "pida",
      note: `Yläraja meni, mutta tuntui raskaalta: paino pysyy ${fmt(w)}, kunnes se tuntuu sopivalta.`,
    };
  }
  if (allTop && up !== null) {
    // Kevyt tuntuma: kaksi askelta kerralla, jos omista painoista löytyy.
    const two = feel === "kevyt" ? (weights ? nextWeightUp(weights, up) : roundWeight(slug, up + m.step)) : null;
    const nw = two && two > up ? two : up;
    return {
      sets: range(target.repsMin, nw),
      advice: "nosta",
      note: nw > up ? `Kaikki sarjat menivät ylärajaan ja tuntui kevyeltä: paino nousee kaksi askelta, ${fmt(nw)}.` : `Kaikki sarjat menivät ylärajaan: paino nousee ${fmt(nw)}.`,
    };
  }
  if (allTop && capped) return cappedProgression(slug, target, last, w, weights?.length === 1);

  const failed = (sets: LoggedSet[] | undefined, weight: number) =>
    !!sets && topWeight(sets) === weight && sets.some((s) => (s.weightKg ?? 0) >= weight && s.reps < target.repsMin);
  if (w > 0 && failed(last, w) && failed(history[1], w)) {
    const tenPct = roundWeight(slug, w * 0.9, inv);
    const nw = weights ? (tenPct < w ? tenPct : nextWeightDown(weights, w)) : tenPct < w ? tenPct : Math.max(0, w - m.step);
    if (nw === null)
      return {
        sets: range(target.repsMin, w, nSets),
        advice: "pida",
        note: `Kevyempää painoa ei ole: tee ${target.repsMin} toistoa hyvällä tekniikalla ja nouse siitä uudelleen.`,
      };
    return {
      sets: range(target.repsMin, nw),
      advice: "kevenna",
      note: `Alaraja jäi kahdesti vajaaksi: kevennetään ${fmt(nw)} ja noustaan uudelleen.`,
    };
  }

  const sets = Array.from({ length: nSets }, (_, i) => {
    const prev = last[Math.min(i, last.length - 1)];
    const step = feel === "kevyt" ? 2 : 1;
    const reps = (prev.weightKg ?? 0) >= w ? Math.min(repTop, Math.max(target.repsMin, prev.reps + step)) : target.repsMin;
    return { reps, weightKg: w || target.weightKg };
  });
  return {
    sets,
    advice: "pida",
    note: capped ? `${capReason(w, weights?.length === 1)}: tavoitteena yksi toisto enemmän sarjaan.` : `Sama paino ${fmt(w)}, tavoitteena yksi toisto enemmän sarjaan.`,
  };
}

const capReason = (w: number, fixed: boolean) =>
  fixed ? `Kiinteä ${fmt(w)} paino` : `${fmt(w)} on suurin paino, jonka omilla välineillä saa`;

/**
 * Paino ei voi nousta: ensin toistot nousevat ylärajan yli, sitten tulee lisäsarja ja lopulta
 * hitaampi tempo. Jokainen vaihe kerrotaan tekstinä.
 */
function cappedProgression(slug: string, target: Target, last: LoggedSet[], w: number, fixed: boolean): Suggestion {
  const cap = capReps(target.repsMax);
  const reason = capReason(w, fixed);
  const minReps = Math.min(...last.map((s) => s.reps));
  const n = Math.max(target.sets, last.length);
  if (minReps < cap) {
    const sets = Array.from({ length: n }, (_, i) => ({ reps: Math.min(cap, (last[Math.min(i, last.length - 1)]?.reps ?? target.repsMax) + 1), weightKg: w }));
    return { sets, advice: "lisaa-toistoja", note: `${reason}: lisätään toisto per sarja (enintään ${cap} ${metaFor(slug).unit === "sekunnit" ? "s" : "toistoa"}).` };
  }
  if (n < target.sets + EXTRA_SETS) {
    return {
      sets: Array.from({ length: n + 1 }, () => ({ reps: target.repsMax, weightKg: w })),
      advice: "lisaa-toistoja",
      note: `${reason} ja toistot ovat täynnä: lisätään sarja (${n + 1} sarjaa).`,
    };
  }
  return {
    sets: Array.from({ length: n }, () => ({ reps: target.repsMax, weightKg: w })),
    advice: "pida",
    note: `${reason}, toistot ja sarjat ovat täynnä: hidasta laskuvaihe, tempo ${SLOW_TEMPO} (lasku 3 s, pito 1 s), tai vaihda vaikeampaan liikkeeseen.`,
    tempo: SLOW_TEMPO,
  };
}

/**
 * Pitkän tauon jälkeen (#38): ensimmäisellä kerralla paino tai toistotavoite kevenee tauon
 * pituuden mukaan, ja seuraavilla kerroilla se palaa tauon edeltävälle tasolle kahdessa
 * askeleessa, jos toistot menevät läpi. Palauttaa null, kun tavallinen progressio riittää.
 */
function afterBreak(slug: string, target: Target, history: LoggedSet[][], ctx: SuggestContext): Suggestion | null {
  const br = ctx.breakInfo;
  const last = history[0];
  if (!br || !last?.length) return null;
  const m = metaFor(slug);
  const inv = ctx.inventory ?? null;
  const weights = inv ? availableWeights(m.load, inv) : null;
  const dates = (ctx.sessions ?? []).map((x) => x.date.slice(0, 10));
  const factor = 1 - br.pct / 100;

  // Liike tehdään ensimmäistä kertaa tauon jälkeen.
  if (!dates[0] || dates[0] <= br.lastBefore) {
    if (m.load === "kehonpaino") {
      const sets = Array.from({ length: target.sets }, (_, i) => ({
        reps: Math.max(1, Math.round(last[Math.min(i, last.length - 1)].reps * factor)),
        weightKg: null,
      }));
      return { sets, advice: "kevenna", note: `Tauko ${br.daysOff} päivää: tavoite ${br.pct} % alempana, nousee takaisin 2–3 treenissä.` };
    }
    const w = topWeight(last);
    if (!w) return null;
    let nw = roundWeight(slug, w * factor, inv);
    if (nw >= w) nw = (weights ? nextWeightDown(weights, w) : Math.max(0, w - m.step)) ?? w;
    return {
      sets: Array.from({ length: target.sets }, () => ({ reps: target.repsMin, weightKg: nw })),
      advice: nw < w ? "kevenna" : "pida",
      note:
        nw < w
          ? `Tauko ${br.daysOff} päivää: paino kevennetty ${fmt(w)} → ${fmt(nw)}. Se palaa takaisin 2–3 treenissä.`
          : `Tauko ${br.daysOff} päivää: kevyempää painoa ei ole, tee alarajan toistot rauhassa.`,
    };
  }

  // Paluu: liike on tehty 1–2 kertaa tauon jälkeen.
  const preIdx = dates.findIndex((d) => d <= br.lastBefore);
  if (preIdx <= 0 || preIdx > 2) return null;
  const pre = history[preIdx];
  if (!last.every((x) => x.reps >= target.repsMin)) return null;

  if (m.load === "kehonpaino") {
    const sets = Array.from({ length: target.sets }, (_, i) => {
      const cur = last[Math.min(i, last.length - 1)].reps;
      const before = pre[Math.min(i, pre.length - 1)].reps;
      const goal = preIdx === 1 ? Math.round(cur + (before - cur) / 2) : before;
      return { reps: Math.max(cur + 1, goal), weightKg: null };
    });
    return { sets, advice: "lisaa-toistoja", note: "Paluu tauolta: tavoite nousee kohti tauon edeltävää tasoa." };
  }
  const w = topWeight(last);
  const pw = topWeight(pre);
  if (pw <= w) return null;
  let nw = preIdx === 1 ? roundWeight(slug, w + (pw - w) / 2, inv) : pw;
  if (nw <= w) nw = (weights ? nextWeightUp(weights, w) : pw) ?? w;
  nw = Math.min(nw, pw);
  if (nw <= w) return null;
  return {
    sets: Array.from({ length: target.sets }, () => ({ reps: target.repsMin, weightKg: nw })),
    advice: "nosta",
    note: `Paluu tauolta: paino nousee ${fmt(nw)} (ennen taukoa ${fmt(pw)}).`,
  };
}

/** Kevennysviikko (#39): vähemmän sarjoja ja kevyempi paino. Historia ohittaa nämä treenit. */
function applyDeload(slug: string, s: Suggestion, inv?: Inventory | null): Suggestion {
  const n = deloadSets(s.sets.length);
  const sets = s.sets.slice(0, n).map((x) => ({ reps: x.reps, weightKg: x.weightKg ? deloadWeight(slug, x.weightKg, inv) : x.weightKg }));
  return {
    sets,
    advice: "kevennys",
    note: `Kevennysviikko: ${n} sarjaa${sets[0]?.weightKg ? " ja noin 10 % kevyempi paino" : ""}. Progressio jatkuu kevennystä edeltäneistä painoista.`,
  };
}
