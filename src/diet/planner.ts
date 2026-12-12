/**
 * Ateriasuunnitelma: sovellus valitsee jokaiselle aterialle ruoan ateriapankista ja skaalaa
 * annokset niin, että päivä osuu kaloritavoitteeseen. Valinta riippuu päivämäärästä, joten
 * sama päivä näyttää aina samalta, mutta päivät vaihtelevat.
 *
 * Satsiruoat (#121): lämpimät ruoat kokataan kerralla koko taloudelle pakkauskokojen mukaan, ja
 * tähteet täyttävät seuraavat lounaat ja päivälliset. Ketju alkaa joka viikon maanantaista.
 */
import { RHYTHMS, type DietStyle, type MealsPerDay, type Slot, type Targets } from "./calc";
import { CATEGORY_ORDER, builtinFood, macrosFor, sumMacros, type Food, type Macros } from "./foods";
import { MEALS, type MealDef } from "./meals";
import { NO_FILTER, adaptMeal, serializeFilter, type FoodFilter } from "./filter";
import { BATCH_SLOTS, householdKcal, type Household } from "./household";
import { addDays, daysBetween, weekStart } from "../training/dates";

const EPOCH_MONDAY = "2024-01-01";

export interface PlannedItem extends Macros {
  food: Food;
  grams: number;
}

export interface PlannedMeal {
  slot: Slot;
  /** Aterian kaloritavoite. */
  target: number;
  meal: MealDef;
  items: PlannedItem[];
  totals: Macros;
  /** Käyttäjä vaihtoi aterian itse. */
  chosen: boolean;
  /** Satsiruoan kokkauskerta tai tähde. */
  batch?: BatchInfo;
  /** Mitä aterialle ostetaan, jos eri kuin oma annos: koko satsi kokkauskerralla, tähteelle ei mitään. */
  shop?: PlannedItem[];
}

export interface BatchInfo {
  /** Kokkauskerta (true) vai tähde (false). */
  cook: boolean;
  cookDate: string;
  cookSlot: Slot;
  /** Montako ateriaa satsi riittää koko taloudelle tällä viikolla. */
  meals: number;
  /** Monesko satsin ateria tämä on (1 = kokkauskerta). */
  index: number;
  /** Ateriat, jotka satsista jää viikon loppuun mennessä yli (voi pakastaa). */
  spare: number;
  /** Reseptin kerroin, 2 = tuplasatsi. */
  multiplier: number;
  /** Mikä satsi on, esim. "vuoka". */
  label: string;
  /** Oma annos osuutena koko satsista. */
  share: number;
  /** Koko satsin ainekset. */
  pot: PlannedItem[];
}

/** Satsiruokien laskentaan tarvittavat tiedot. Ilman tätä jokainen ateria suunnitellaan erikseen. */
export interface BatchContext {
  household: Household;
  /**
   * Perustavoite ilman treeni- ja lepopäivän vaihtelua. Satsit valitaan ja mitoitetaan sillä,
   * jotta tähde on sama, katsoipa suunnitelmaa miltä viikon päivältä tahansa.
   */
  base: Pick<Targets, "kcal" | "protein">;
  /** Käyttäjän vaihtamat ateriat päivittäin, vähintään viikon maanantaista suunniteltavaan päivään. */
  choices: Map<string, Partial<Record<Slot, string>>>;
}

export interface DayPlan {
  date: string;
  meals: PlannedMeal[];
  totals: Macros;
}

const foodOf = (key: string): Food => {
  const f = builtinFood(key);
  if (!f) throw new Error(`Tuntematon elintarvike ateriapankissa: ${key}`);
  return f;
};

export const mealIsVeg = (m: MealDef) => m.items.every(([k]) => foodOf(k).veg);

/** Aterian ravintoarvot perusannoksella. */
export const baseMacros = (m: MealDef): Macros => sumMacros(m.items.map(([k, g]) => macrosFor(foodOf(k), g)));

/** Ateriapankki ruokarajoitusten mukaan muokattuna. Välimuisti, koska suunnitelma kysyy pankkia jokaiselle aterialle. */
let bankCache: { key: string; meals: MealDef[]; byKey: Map<string, MealDef> } | null = null;
function mealBank(filter: FoodFilter) {
  const key = serializeFilter(filter);
  if (bankCache?.key !== key) {
    const meals = MEALS.map((m) => adaptMeal(m, filter)).filter((m): m is MealDef => !!m);
    bankCache = { key, meals, byKey: new Map(meals.map((m) => [m.key, m])) };
  }
  return bankCache;
}

/** Ateria ruokarajoitusten mukaan muokattuna, tai undefined jos sitä ei voi syödä rajoitusten takia. */
export const plannedMealByKey = (key: string, filter: FoodFilter = NO_FILTER) => mealBank(filter).byKey.get(key);

/** Rajoitusten vaikutus ateriapankkiin: montako ateriaa muokattiin ja mitkä jäivät pois. */
export function filterEffect(filter: FoodFilter, style: DietStyle): { swapped: number; dropped: MealDef[] } {
  const bank = mealBank(filter);
  const own = MEALS.filter((m) => style !== "kasvis" || mealIsVeg(m));
  return {
    swapped: bank.meals.filter((m) => m.swaps && (style !== "kasvis" || mealIsVeg(m))).length,
    dropped: own.filter((m) => !bank.byKey.has(m.key)),
  };
}

/** Ateriat, jotka sopivat aterialle, ruokavalioon ja ruokarajoituksiin, aakkosjärjestyksessä. */
export function candidatesFor(slot: Slot, style: DietStyle, filter: FoodFilter = NO_FILTER): MealDef[] {
  return mealBank(filter)
    .meals.filter((m) => m.slots.includes(slot) && (style !== "kasvis" || mealIsVeg(m)))
    .sort((a, b) => a.name.localeCompare(b.name, "fi"));
}

/** Käyttäjän valitsema ateria, jos se sopii aterialle, ruokavalioon ja ruokarajoituksiin. */
function ownChoice(key: string | undefined, slot: Slot, style: DietStyle, filter: FoodFilter): MealDef | undefined {
  const own = key ? plannedMealByKey(key, filter) : undefined;
  return own && own.slots.includes(slot) && (style !== "kasvis" || mealIsVeg(own)) ? own : undefined;
}

/** FNV-1a ja loppusekoitus (murmur3 fmix): pelkän FNV:n alimmat bitit vaihtelevat liian vähän. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Proteiiniosuudeltaan tavoitetta lähimmät viisi ateriaa niistä, jotka skaalautuvat aterian kaloritavoitteeseen. */
function shortlist(slot: Slot, style: DietStyle, filter: FoodFilter, proteinShare: number, targetKcal: number): MealDef[] {
  const all = candidatesFor(slot, style, filter);
  const fits = all.filter((m) => {
    const k = baseMacros(m).kcal;
    return k * MAX_SCALE >= targetKcal * 0.95 && k * MIN_SCALE <= targetKcal * 1.05;
  });
  return (fits.length >= 3 ? fits : all)
    .map((m) => {
      const b = baseMacros(m);
      return { m, d: Math.abs((b.protein * 4) / b.kcal - proteinShare) };
    })
    .sort((a, b) => a.d - b.d || a.m.key.localeCompare(b.m.key))
    .slice(0, 5)
    .map((x) => x.m);
}

/**
 * Valitsee päivän ateriat lyhytlistoilta päivämäärän mukaan. Edellisen päivän ateriat jätetään
 * pois (ketju alkaa viikon maanantaista), joten sama ruoka ei toistu peräkkäisinä päivinä.
 */
function chooseMeals(
  date: string,
  mealsPerDay: MealsPerDay,
  style: DietStyle,
  filter: FoodFilter,
  targets: Pick<Targets, "kcal" | "protein">,
  choices: Partial<Record<Slot, string>>,
  fixed: Partial<Record<Slot, MealDef>> = {},
): { meal: MealDef; chosen: boolean }[] {
  const proteinShare = targets.kcal > 0 ? (targets.protein * 4) / targets.kcal : 0.25;
  const weekday = ((daysBetween(EPOCH_MONDAY, date) % 7) + 7) % 7;
  const yesterday = weekday > 0 ? new Set(chooseMeals(addDays(date, -1), mealsPerDay, style, filter, targets, {}).map((x) => x.meal.key)) : new Set<string>();
  const used = new Set<string>();
  return RHYTHMS[mealsPerDay].map(({ slot, share }) => {
    // Satsiruoka on valittu jo viikon ketjussa.
    const set = fixed[slot];
    if (set) {
      used.add(set.key);
      return { meal: set, chosen: false };
    }
    // Rajoitusten takia pois jäänyt oma valinta ei kelpaa, jolloin sovellus valitsee aterian itse.
    const valid = ownChoice(choices[slot], slot, style, filter);
    let meal = valid;
    if (!meal) {
      const top = shortlist(slot, style, filter, proteinShare, targets.kcal * share);
      const notUsed = top.filter((m) => !used.has(m.key));
      const fresh = notUsed.filter((m) => !yesterday.has(m.key));
      const options = fresh.length ? fresh : notUsed.length ? notUsed : top;
      meal = options[hash(`${date}:${slot}`) % options.length];
    }
    used.add(meal.key);
    return { meal, chosen: !!valid };
  });
}

/** Pyöristää määrän järkeväksi: kappaletavara kokonaisiksi kappaleiksi, muut 1, 5 tai 10 g tarkkuudella. */
export function roundGrams(food: Food, g: number): number {
  if (food.countable && food.portion) return Math.max(1, Math.round(g / food.portion.g)) * food.portion.g;
  if (g < 20) return Math.max(1, Math.round(g));
  if (g < 100) return Math.round(g / 5) * 5;
  return Math.round(g / 10) * 10;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const MIN_SCALE = 0.5;
const MAX_SCALE = 2.2;
/** Ateriaa säädetään päivän korjauksessa, jos tästä osuudesta energiaa voi säätää grammoittain. */
const FLEX_MIN = 0.3;

function scaleMeal(meal: MealDef, factor: number): PlannedItem[] {
  return meal.items.map(([k, g]) => {
    const food = foodOf(k);
    const grams = roundGrams(food, g * factor);
    return { food, grams, ...macrosFor(food, grams) };
  });
}

/** Satsin oma annos: grammat pyöristetään, mutta kappaletavaraa ei, koska vuoasta otetaan lusikalla. */
function plateGrams(g: number): number {
  if (g < 20) return Math.round(g);
  if (g < 100) return Math.round(g / 5) * 5;
  return Math.round(g / 10) * 10;
}

const itemOf = (food: Food, grams: number): PlannedItem => ({ food, grams, ...macrosFor(food, grams) });

/** Satsin ravintoarvot reseptin mukaan. */
export const potMacros = (m: MealDef): Macros => sumMacros((m.pot?.items ?? []).map(([k, g]) => macrosFor(foodOf(k), g)));

/** Satsiruoat, joiden proteiiniosuus on lähimpänä tavoitetta. */
function potShortlist(slot: Slot, style: DietStyle, filter: FoodFilter, proteinShare: number): MealDef[] {
  return candidatesFor(slot, style, filter)
    .filter((m) => m.pot)
    .map((m) => {
      const b = potMacros(m);
      return { m, d: Math.abs((b.protein * 4) / b.kcal - proteinShare) };
    })
    .sort((a, b) => a.d - b.d || a.m.key.localeCompare(b.m.key))
    .slice(0, 6)
    .map((x) => x.m);
}

/** Satsi mitoitetaan riittämään vähintään näin moneksi päiväksi; tarvittaessa resepti tuplataan. */
const MIN_POT_DAYS = 2;
/** Riittää, jos satsi kattaa tämän osuuden tavoitteesta (3 ateriaa 4:stä on vielä hyvä). */
const POT_FILL = 0.75;
const MAX_MULTIPLIER = 3;
/** Oma annos on enintään näin paljon tavallista ateriaa suurempi, vaikka satsia jäisi yli. */
const MAX_PLATE = 1.2;

type ChainSlot = { meal: MealDef; chosen: boolean; batch?: BatchInfo };

/**
 * Viikon satsiketju: kenen tahansa päivän suunnitelma laskee saman ketjun viikon maanantaista,
 * joten tähde on sama ruoka, joka kokkauspäivänä ehdotettiin. Avain on `päivä:ateria`.
 */
function batchWeek(monday: string, mealsPerDay: MealsPerDay, style: DietStyle, filter: FoodFilter, ctx: BatchContext): Map<string, ChainSlot> {
  const out = new Map<string, ChainSlot>();
  const slots = RHYTHMS[mealsPerDay].filter((r) => BATCH_SLOTS[ctx.household.batch].includes(r.slot));
  if (!slots.length || ctx.base.kcal <= 0) return out;
  const total = householdKcal(ctx.household, ctx.base.kcal);
  // Koko talouden yhden aterian tarve
  const need = (total * slots.reduce((s, r) => s + r.share, 0)) / slots.length;
  const ownShare = ctx.base.kcal / total;
  const proteinShare = (ctx.base.protein * 4) / ctx.base.kcal;
  const positions = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).flatMap((date) => slots.map((r) => ({ date, slot: r.slot })));

  let pot: { meal: MealDef; info: BatchInfo; next: number } | null = null;
  const recent: string[] = [];
  for (let i = 0; i < positions.length; i++) {
    const { date, slot } = positions[i];
    const key = `${date}:${slot}`;
    const own = ownChoice(ctx.choices.get(date)?.[slot], slot, style, filter);
    // Kertaruoka (esim. salaatti) ei kuluta satsia, joten tähteet jatkuvat seuraavalla aterialla.
    if (own && !own.pot) {
      out.set(key, { meal: own, chosen: true });
      continue;
    }
    if (pot && pot.next <= pot.info.meals && (!own || own.key === pot.meal.key) && pot.meal.slots.includes(slot)) {
      out.set(key, { meal: pot.meal, chosen: !!own, batch: { ...pot.info, cook: false, index: pot.next++ } });
      continue;
    }
    let meal = own;
    if (!meal) {
      const top = potShortlist(slot, style, filter, proteinShare);
      const fresh = top.filter((m) => !recent.includes(m.key));
      const options = fresh.length ? fresh : top;
      if (!options.length) {
        // Satsiruokaa ei ole (esim. rajoitusten takia): ateria valitaan tavalliseen tapaan.
        pot = null;
        continue;
      }
      meal = options[hash(`${date}:${slot}:satsi`) % options.length];
    }
    const potKcal = potMacros(meal).kcal;
    // Viikon lopussa riittää pienempi satsi, jottei tähteitä jää turhaan.
    const left = positions.length - i;
    const wanted = Math.min(MIN_POT_DAYS * slots.length, left);
    let multiplier = 1;
    while (multiplier < MAX_MULTIPLIER && multiplier * potKcal < POT_FILL * wanted * need) multiplier++;
    const full = Math.max(1, Math.round((multiplier * potKcal) / need));
    const meals = Math.min(full, left);
    const info: BatchInfo = {
      cook: true,
      cookDate: date,
      cookSlot: slot,
      meals,
      index: 1,
      spare: full - meals,
      multiplier,
      label: meal.pot!.label,
      share: ownShare * Math.min(1 / meals, (MAX_PLATE * need) / (multiplier * potKcal)),
      pot: meal.pot!.items.map(([k, g]) => {
        const food = foodOf(k);
        return itemOf(food, roundGrams(food, g * multiplier));
      }),
    };
    pot = { meal, info, next: 2 };
    recent.unshift(meal.key);
    recent.length = Math.min(recent.length, 2);
    out.set(key, { meal, chosen: !!own, batch: info });
  }
  return out;
}

/** Oma annos satsista. */
const plateOf = (b: BatchInfo): PlannedItem[] =>
  b.pot.map((it) => itemOf(it.food, plateGrams(it.grams * b.share))).filter((it) => it.grams > 0);

/** Osuus aterian energiasta, jota voi säätää grammoittain (ei kappaletavaraa). */
function flexibleShare(m: PlannedMeal): number {
  const flex = m.items.filter((it) => !it.food.countable).reduce((s, it) => s + it.kcal, 0);
  return m.totals.kcal > 0 ? flex / m.totals.kcal : 0;
}

/**
 * Päivän ateriasuunnitelma. `choices` sisältää käyttäjän vaihtamat ateriat (ateria → aterian avain)
 * ja `filter` ruokarajoitukset, joiden mukaan kielletyt ruoat korvataan. `batch` ottaa käyttöön
 * satsiruoat: lämpimät ateriat tulevat viikon satsiketjusta, ja muut ateriat tasaavat päivän.
 */
export function planDay(
  date: string,
  targets: Pick<Targets, "kcal" | "protein">,
  mealsPerDay: MealsPerDay,
  style: DietStyle,
  choices: Partial<Record<Slot, string>> = {},
  filter: FoodFilter = NO_FILTER,
  batch?: BatchContext,
): DayPlan {
  const chain = batch ? batchWeek(weekStart(date), mealsPerDay, style, filter, batch) : new Map<string, ChainSlot>();
  const fromChain = RHYTHMS[mealsPerDay].map(({ slot }) => chain.get(`${date}:${slot}`));
  const fixed: Partial<Record<Slot, MealDef>> = {};
  RHYTHMS[mealsPerDay].forEach(({ slot }, i) => {
    if (fromChain[i]) fixed[slot] = fromChain[i]!.meal;
  });
  const chosen = chooseMeals(date, mealsPerDay, style, filter, targets, choices, fixed);
  // Talous syö satsiaterioilla samaa ruokaa, joten niiden kertaruoat ostetaan kaikille.
  const people = batch && batch.base.kcal > 0 ? householdKcal(batch.household, batch.base.kcal) / batch.base.kcal : 1;
  const shared = batch ? BATCH_SLOTS[batch.household.batch] : [];
  const picked = RHYTHMS[mealsPerDay].map(({ slot, share }, i) => {
    const { meal } = chosen[i];
    const target = targets.kcal * share;
    const c = fromChain[i];
    return {
      slot,
      target,
      meal,
      chosen: c ? c.chosen : chosen[i].chosen,
      factor: clamp(target / baseMacros(meal).kcal, MIN_SCALE, MAX_SCALE),
      batch: c?.batch,
      plate: c?.batch ? plateOf(c.batch) : undefined,
      shared: shared.includes(slot),
    };
  });

  // Pyöristykset (esim. kokonaiset kananmunat) ja skaalauksen rajat heittävät summaa. Erotus
  // jaetaan aterioille, joiden annosta voi säätää grammoittain.
  let best: PlannedMeal[] = [];
  let bestDiff = Infinity;
  for (let round = 0; round < 8; round++) {
    const meals: PlannedMeal[] = picked.map((p) => {
      const items = p.plate ?? scaleMeal(p.meal, p.factor);
      const shop = p.batch ? (p.batch.cook ? p.batch.pot : []) : p.shared && people > 1 ? items.map((it) => itemOf(it.food, roundGrams(it.food, it.grams * people))) : undefined;
      return { slot: p.slot, target: p.target, meal: p.meal, items, totals: sumMacros(items), chosen: p.chosen, batch: p.batch, shop };
    });
    const diff = targets.kcal - sumMacros(meals.map((m) => m.totals)).kcal;
    if (Math.abs(diff) < bestDiff) {
      best = meals;
      bestDiff = Math.abs(diff);
    }
    if (Math.abs(diff) < targets.kcal * 0.02) break;
    // Vain grammoittain säädettävä osa muuttuu, joten korjaus mitoitetaan sen mukaan. Satsin annos on kiinteä.
    const flexIdx = meals.map((m, i) => (!picked[i].plate && flexibleShare(m) >= FLEX_MIN ? i : -1)).filter((i) => i >= 0);
    const flexKcal = flexIdx.reduce((sum, i) => sum + meals[i].totals.kcal * flexibleShare(meals[i]), 0);
    if (flexKcal <= 0) break;
    for (const i of flexIdx) picked[i].factor = clamp(picked[i].factor * (1 + diff / flexKcal), MIN_SCALE, MAX_SCALE);
  }
  const meals = best;
  return { date, meals, totals: sumMacros(meals.map((m) => m.totals)) };
}

/** Ostoslista suunnitelmista: elintarvikkeet yhteenlaskettuina, ryhmittäin. Satsi on mukana kerran kokonaisena. */
export function shoppingList(plans: DayPlan[]): { food: Food; grams: number }[] {
  const totals = new Map<string, { food: Food; grams: number }>();
  for (const p of plans)
    for (const m of p.meals)
      for (const it of m.shop ?? m.items) {
        const cur = totals.get(it.food.key) ?? { food: it.food, grams: 0 };
        cur.grams += it.grams;
        totals.set(it.food.key, cur);
      }
  return [...totals.values()].sort(
    (a, b) => CATEGORY_ORDER.indexOf(a.food.category) - CATEGORY_ORDER.indexOf(b.food.category) || a.food.name.localeCompare(b.food.name, "fi"),
  );
}

/** Määrä luettavassa muodossa, esim. "2 kpl (120 g)" tai "350 g". */
export function amountLabel(food: Pick<Food, "countable" | "portion">, grams: number): string {
  const g = grams >= 1000 ? `${(grams / 1000).toLocaleString("fi-FI", { maximumFractionDigits: 1 })} kg` : `${Math.round(grams)} g`;
  if (food.countable && food.portion) {
    const n = Math.round((grams / food.portion.g) * 10) / 10;
    return `${n.toLocaleString("fi-FI")} kpl (${g})`;
  }
  return g;
}

/** Ostoslistan määrä: pakkauksina myytävät ruoat kokonaisina pakkauksina, esim. "2 × rasia 400 g". */
export function shoppingAmountLabel(food: Pick<Food, "countable" | "portion" | "pack">, grams: number): string {
  // Pieni vajaus (alle 10 % pakkauksesta) ei vaadi uutta pakkausta.
  if (food.pack) return `${Math.max(1, Math.ceil(grams / food.pack.g - 0.1))} × ${food.pack.label}`;
  return amountLabel(food, grams);
}

/** Reseptin määrä: kokonaiset pakkaukset pakkauksina ("2 × pussi 400 g"), muut grammoina. */
export function recipeAmountLabel(food: Pick<Food, "countable" | "portion" | "pack">, grams: number): string {
  const n = food.pack ? Math.round(grams / food.pack.g) : 0;
  if (food.pack && n >= 1 && Math.abs(grams / food.pack.g - n) < 0.1) return `${n} × ${food.pack.label}`;
  return amountLabel(food, grams);
}
