/** Käynnissä oleva treeni. Tallentuu localStorageen, joten se säilyy vaikka sovellus suljetaan. */
import { createProgram, exerciseHistoryWithMeta, getInventory, getProfile, getSetting, setSetting, workoutDates, type Program, type ProgramDay } from "./repo";
import { suggest, type Advice, type LoggedSet, type SuggestContext } from "./progression";
import {
  breakStatus,
  deloadStatus,
  dumbbellSetup,
  estimateMinutes,
  fitToBudget,
  goalSetCounts,
  mainCount,
  orderForDumbbells,
  warmupSets,
  type BreakInfo,
  type DeloadStatus,
} from "./adjust";
import { getDietProfile } from "../diet/repo";
import { todayIso } from "./dates";
import { estimateStartWeight, generateProgram, repRange, type Goal, type Level } from "./generator";
import { metaFor } from "./meta";
import type { Inventory } from "./inventory";
import { isLowReadiness, listAvoided, type Feel, type Readiness } from "./prefs";
import { postureBlock, postureEnabled } from "./posture";

export interface DraftSet {
  reps: number | null;
  weightKg: number | null;
  done: boolean;
}

export interface DraftExercise {
  slug: string;
  repsMin: number;
  repsMax: number;
  restSec: number;
  advice: Advice;
  note: string;
  previous: LoggedSet[] | null;
  rows: DraftSet[];
  /** Lämmittelysarjat (#40): eivät tallennu eivätkä vaikuta progressioon tai ennätyksiin. */
  warmups?: DraftSet[];
  /** Ohjelman liike, jos liike on vaihdettu tälle treenille (#41). */
  originalSlug?: string;
  /** Miltä liike tuntui (#45). */
  feel?: Feel;
  /** Ryhtiosion liike (#87), ei ohjelmassa. */
  posture?: boolean;
  /** Ehdotettu tempo (#89). */
  tempo?: string;
}

export interface WorkoutDraft {
  programId: number | null;
  dayId: number | null;
  dayName: string;
  startedAt: number;
  notes: string;
  exercises: DraftExercise[];
  /** Kevennysviikon treeni (#39). */
  deload?: boolean;
  /** Treeni lyhennetty aikabudjettiin (#42). */
  shortened?: boolean;
  budgetMin?: number | null;
  /** Ohjelman taso ja tavoite liikkeen vaihtoa varten (#41). */
  level?: Level | null;
  goal?: Goal | null;
  /** Päivän vire (#47). */
  readiness?: Readiness | null;
}

const KEY = "treeni.activeWorkout";

export function loadDraft(): WorkoutDraft | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as WorkoutDraft) : null;
  } catch {
    return null;
  }
}

export function saveDraft(d: WorkoutDraft | null) {
  if (d) localStorage.setItem(KEY, JSON.stringify(d));
  else localStorage.removeItem(KEY);
}

export interface PlannedExercise {
  slug: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSec: number;
  weightKg: number | null;
}

export interface PlanItem extends PlannedExercise {
  advice: Advice;
  note: string;
  suggested: LoggedSet[];
  previous: LoggedSet[] | null;
  warmups: LoggedSet[];
  /** Käsipainojen säätöohje (#40). */
  setup: string | null;
  /** Ryhtiosion liike (#87): lisätään päivän loppuun, ei tallennu ohjelmaan. */
  posture?: boolean;
  /** Ehdotettu tempo (#89). */
  tempo?: string;
}

export interface DayPlan {
  items: PlanItem[];
  breakInfo: BreakInfo | null;
  deload: DeloadStatus;
  /** Treeni lyhennettiin aikabudjettiin. */
  shortened: boolean;
  /** Arvioitu kesto minuutteina (lyhennettynä, jos budjetti on valittu). */
  minutes: number;
  /** Koko treenin arvioitu kesto. */
  fullMinutes: number;
  /** Kehon tavoite (#54), joka säätää apuliikkeiden volyymia. */
  bodyGoal: "pudotus" | "yllapito" | "massa" | null;
}

export interface PlanOptions {
  /** Ohjelman tiedot kevennysviikkoa ja ryhtiosion tasoa varten. */
  program?: { id: number; startDate: string; blockWeeks: number; level?: Level | null } | null;
  /** Aikabudjetti minuutteina; null = koko treeni (#42). */
  budgetMin?: number | null;
  /** Päivä, jolle suunnitellaan (oletus tänään). */
  date?: string;
  /** Päivän vire (#47): huonona päivänä apuliikkeistä lähtee sarja ja painot eivät nouse. */
  readiness?: Readiness | null;
  /** Ryhtiosio (#87); oletuksena asetuksen mukaan. */
  posture?: boolean;
}

const deloadKey = (programId: number) => `deload.start.${programId}`;

/** Käsin aloitettu kevennysviikko (#39), tai null. */
export async function manualDeloadStart(programId: number): Promise<string | null> {
  return getSetting(deloadKey(programId));
}

/** Aloittaa kevennysviikon tänään (kun useampi liike on jumittanut). */
export async function startDeloadNow(programId: number) {
  await setSetting(deloadKey(programId), todayIso());
}

/** Kevennysviikon tila päivälle. */
export async function deloadFor(program: PlanOptions["program"], date = todayIso()): Promise<DeloadStatus> {
  if (!program) return { active: false, reason: null, from: "", to: "" };
  return deloadStatus(program, await manualDeloadStart(program.id), date);
}

/** Ohjelman päivän liikkeet ehdotetuilla painoilla ja toistoilla historian perusteella. */
export async function planDayFull(day: ProgramDay, opts: PlanOptions = {}): Promise<DayPlan> {
  const date = opts.date ?? todayIso();
  const [inventory, dates, deload, bodyGoal, posture, avoided] = await Promise.all([
    getInventory(),
    workoutDates(),
    deloadFor(opts.program, date),
    getBodyGoal(),
    opts.posture ?? postureEnabled(),
    listAvoided().catch(() => []),
  ]);
  // Ryhtiosio (#87) päivän loppuun: ei ohjelmassa, joten se ei muuta tallennettua ohjelmaa.
  const extra = posture
    ? postureBlock(
        day.position,
        inventory.items,
        day.exercises.map((e) => e.slug),
        opts.program?.level ?? null,
        avoided.map((a) => a.slug),
      )
    : [];
  const planned = [...day.exercises, ...extra];
  const history = await exerciseHistoryWithMeta(planned.map((e) => e.slug));
  // Tauko lasketaan aina tästä päivästä: kalenterin tulevat päivät eivät ole vielä taukoa.
  const breakInfo = breakStatus(dates, todayIso());
  const low = isLowReadiness(opts.readiness);
  const ctx = (slug: string): SuggestContext => ({
    inventory,
    sessions: history.get(slug)?.sessions,
    breakInfo,
    deload: deload.active,
    lowReadiness: low,
    bodyGoal,
  });

  let items: PlanItem[] = planned.map((e) => {
    const h = history.get(e.slug)?.sets ?? [];
    const s = suggest(e.slug, { sets: e.sets, repsMin: e.repsMin, repsMax: e.repsMax, weightKg: e.weightKg }, h, ctx(e.slug));
    return {
      slug: e.slug,
      sets: s.sets.length,
      repsMin: e.repsMin,
      repsMax: e.repsMax,
      restSec: e.restSec,
      weightKg: e.weightKg,
      advice: s.advice,
      note: s.note,
      ...(s.tempo ? { tempo: s.tempo } : {}),
      suggested: s.sets,
      previous: h[0] ?? null,
      warmups: [],
      setup: dumbbellSetup(e.slug, s.sets[0]?.weightKg ?? null, inventory),
      ...(extra.includes(e as (typeof extra)[number]) ? { posture: true } : {}),
    };
  });
  const tail = items.filter((it) => it.posture);
  items = orderForDumbbells(items.filter((it) => !it.posture).map((it) => ({ ...it, weightKg: it.suggested[0]?.weightKg ?? it.weightKg }))).map((it) => ({
    ...it,
    weightKg: day.exercises.find((e) => e.slug === it.slug)?.weightKg ?? null,
  }));
  items = [...items, ...tail];
  // Kehon tavoite (#54): apuliikkeiden volyymi −20 % pudotuksessa, +20 % massakaudella. Ei kevennysviikolla.
  if (bodyGoal && !deload.active) {
    // Generaattorin päivissä on enintään kolme pääliikettä; loput lasketaan apuliikkeiksi, vaikka olisivat moninivelliikkeitä.
    const counts = goalSetCounts(
      items.map((it) => it.sets),
      Math.min(mainCount(items), 3),
      bodyGoal,
    );
    items = items.map((it, i) => {
      const n = counts[i];
      if (n === it.sets) return it;
      const last = it.suggested[it.suggested.length - 1];
      const suggested = n < it.suggested.length ? it.suggested.slice(0, n) : [...it.suggested, ...Array.from({ length: n - it.suggested.length }, () => ({ ...last }))];
      return { ...it, sets: n, suggested };
    });
  }
  if (low) {
    const mains = mainCount(items);
    items = items.map((it, i) => (i >= mains && it.sets > 1 ? { ...it, sets: it.sets - 1, suggested: it.suggested.slice(0, it.sets - 1) } : it));
  }
  addWarmups(items, inventory);

  const timed = (list: PlanItem[]) => list.map((it) => ({ ...it, warmups: it.warmups.length }));
  const fullMinutes = estimateMinutes(timed(items));
  const fit = fitToBudget(timed(items), opts.budgetMin ?? null, tail.length);
  if (fit.shortened) {
    items = fit.items.map((f) => {
      const it = items.find((x) => x.slug === f.slug)!;
      return { ...it, sets: f.sets, suggested: it.suggested.slice(0, f.sets) };
    });
  }
  return { items, breakInfo, deload, shortened: fit.shortened, minutes: estimateMinutes(timed(items)), fullMinutes, bodyGoal };
}

/** Asetus, johon tallentuu vaihdettu kehon tavoite (#54), kunnes uusi jakso aloitetaan tai ehdotus ohitetaan. */
export const NEW_BLOCK_KEY = "goal.newBlock";

/** Kehon tavoite ruokavalion profiilista (#54), tai null jos sitä ei ole asetettu. */
export async function getBodyGoal(): Promise<"pudotus" | "yllapito" | "massa" | null> {
  try {
    return (await getDietProfile()).goal;
  } catch {
    return null;
  }
}

/** Lämmittelysarjat päivän ensimmäiseen painoliikkeeseen (#40). */
function addWarmups(items: PlanItem[], inventory: Inventory) {
  const first = items.find((it) => metaFor(it.slug).load !== "kehonpaino" && it.suggested[0]?.weightKg);
  if (first) first.warmups = warmupSets(first.slug, first.suggested[0].weightKg, inventory);
}

/** Päivän suunnitelma pelkkinä liikkeinä (kalenteri ym.). */
export async function planDay(day: ProgramDay, opts: PlanOptions = {}): Promise<PlanItem[]> {
  return (await planDayFull(day, opts)).items;
}

const toRows = (sets: LoggedSet[]): DraftSet[] => sets.map((s) => ({ reps: s.reps, weightKg: s.weightKg, done: false }));

export async function buildDraft(
  program: { id: number; startDate: string; blockWeeks: number; level?: Level | null; goal?: Goal | null } | null,
  day: ProgramDay,
  budgetMin: number | null = null,
  readiness: Readiness | null = null,
): Promise<WorkoutDraft> {
  const plan = await planDayFull(day, { program, budgetMin, readiness });
  return {
    programId: program?.id ?? null,
    dayId: day.id,
    dayName: day.name,
    startedAt: Date.now(),
    notes: "",
    deload: plan.deload.active,
    shortened: plan.shortened,
    budgetMin,
    level: program?.level ?? null,
    goal: program?.goal ?? null,
    readiness,
    exercises: plan.items.map((p) => ({
      slug: p.slug,
      repsMin: p.repsMin,
      repsMax: p.repsMax,
      restSec: p.restSec,
      advice: p.advice,
      note: p.note,
      previous: p.previous,
      rows: toRows(p.suggested),
      warmups: p.warmups.length ? toRows(p.warmups) : undefined,
      ...(p.posture ? { posture: true } : {}),
      ...(p.tempo ? { tempo: p.tempo } : {}),
    })),
  };
}

/**
 * Vaihtaa liikkeen vain tähän treeniin (#41). Uudelle liikkeelle lasketaan ehdotus sen omasta
 * historiasta, tai aloituspaino arvioidaan kehonpainosta. Ohjelma ei muutu.
 */
export async function swapExercise(draft: WorkoutDraft, index: number, slug: string): Promise<WorkoutDraft> {
  const ex = draft.exercises[index];
  const [history, inventory, profile] = await Promise.all([exerciseHistoryWithMeta([slug]), getInventory(), getProfile()]);
  const sameUnit = metaFor(slug).unit === metaFor(ex.slug).unit;
  const [repsMin, repsMax] =
    sameUnit || !draft.level || !draft.goal ? [ex.repsMin, ex.repsMax] : repRange(slug, draft.level, draft.goal, false);
  const start =
    draft.level && draft.goal
      ? estimateStartWeight(slug, { level: draft.level, goal: draft.goal, bodyweightKg: profile.weightKg, sex: profile.sex, inventory })
      : null;
  const h = history.get(slug);
  const s = suggest(slug, { sets: ex.rows.length, repsMin, repsMax, weightKg: start }, h?.sets ?? [], {
    inventory,
    sessions: h?.sessions,
    deload: draft.deload,
  });
  const copy: WorkoutDraft = structuredClone(draft);
  copy.exercises[index] = {
    ...ex,
    slug,
    repsMin,
    repsMax,
    advice: s.advice,
    note: s.note,
    previous: h?.sets[0] ?? null,
    rows: toRows(s.sets),
    warmups: undefined,
    originalSlug: ex.originalSlug ?? ex.slug,
  };
  if (copy.exercises[index].originalSlug === slug) delete copy.exercises[index].originalSlug;
  return copy;
}

/**
 * Ohjelman liikkeet, joissa alaraja on jäänyt kahdesti peräkkäin vajaaksi (#39).
 * Kun niitä on vähintään STALL_LIMIT, sovellus ehdottaa kevennysviikkoa etuajassa.
 */
export async function stalledExercises(program: { days: ProgramDay[] }): Promise<string[]> {
  const all = program.days.flatMap((d) => d.exercises);
  const slugs = [...new Set(all.map((e) => e.slug))];
  const [history, inventory] = await Promise.all([exerciseHistoryWithMeta(slugs), getInventory()]);
  return slugs.filter((slug) => {
    const e = all.find((x) => x.slug === slug)!;
    const h = history.get(slug);
    if (!h) return false;
    return suggest(slug, { sets: e.sets, repsMin: e.repsMin, repsMax: e.repsMax, weightKg: e.weightKg }, h.sets, { inventory }).advice === "kevenna";
  });
}

/**
 * Uusi jakso (#34) nykyisillä välineillä, vältettävillä liikkeillä ja kehon tavoitteella.
 * Palauttaa false, jos ohjelmalta puuttuu taso tai tavoite: silloin tarvitaan ohjattu aloitus.
 */
export async function createNextBlock(program: Program, levelUp: boolean): Promise<boolean> {
  if (!program.level || !program.goal) return false;
  const [profile, inventory, avoided, bodyGoal] = await Promise.all([getProfile(), getInventory(), listAvoided(), getBodyGoal()]);
  // Uusi jakso ottaa käyttöön nykyiset välineet ja painot (#37).
  const settings = {
    level: levelUp ? ("keskitaso" as const) : program.level,
    // Massakausi (#54) ohjaa ohjelman lihasmassatavoitteeseen; muut kehon tavoitteet pitävät ohjelman tavoitteen.
    goal: bodyGoal === "massa" ? ("lihasmassa" as const) : program.goal,
    weekdays: program.weekdays,
    equipment: inventory.items,
    inventory,
    avoid: avoided.map((a) => a.slug),
    bodyweightKg: profile.weightKg,
    sex: profile.sex,
    variation: program.variation + 1,
  };
  await createProgram(settings, generateProgram(settings));
  await setSetting(NEW_BLOCK_KEY, "");
  return true;
}
