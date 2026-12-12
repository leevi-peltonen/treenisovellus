/**
 * Lihaskartta (#48): mihin lihaksiin liikkeen sarjat kohdistuvat ja paljonko viikossa.
 *
 * Liikkeen lihakset luetaan liikepankin `muscles`-tekstistä: ensimmäinen lihas on pääkohde
 * (1 sarja = 1 sarja), muut avustavia (1 sarja = ½ sarjaa). Lonkkasaranaliikkeissä
 * (pakarat + takareidet) molemmat ovat pääkohteita. Näin ei tarvitse
 * ylläpitää erillistä taulukkoa, ja omat liikkeet toimivat samalla tavalla.
 */
import type { MuscleGroup } from "../data/exercises";
import { addDays, weekStart } from "./dates";
import { exerciseBySlug } from "./meta";
import type { SetRow } from "./stats";

export const REGIONS = ["Rinta", "Selkä", "Olkapäät", "Hauikset", "Ojentajat", "Vatsa", "Pakarat", "Etureidet", "Takareidet", "Pohkeet"] as const;
export type Region = (typeof REGIONS)[number];

/** Avainsana (pienillä kirjaimilla, sanan alku) -> lihasalue. Pidempi osuma ensin. */
const KEYWORDS: [string, Region[]][] = [
  ["leveät selkä", ["Selkä"]],
  ["alaselk", ["Selkä"]],
  ["yläselk", ["Selkä"]],
  ["lapaluiden", ["Selkä"]],
  ["selk", ["Selkä"]],
  ["alarinta", ["Rinta"]],
  ["rinta", ["Rinta"]],
  ["etuolka", ["Olkapäät"]],
  ["keskiolka", ["Olkapäät"]],
  ["takaolka", ["Olkapäät"]],
  ["olkapä", ["Olkapäät"]],
  ["hauis", ["Hauikset"]],
  ["olkavarsi", ["Hauikset"]],
  ["kyynärvar", ["Hauikset"]],
  ["ojentaj", ["Ojentajat"]],
  ["vatsa", ["Vatsa"]],
  ["alavatsa", ["Vatsa"]],
  ["vinot", ["Vatsa"]],
  ["syvät", ["Vatsa"]],
  ["suorat", ["Vatsa"]],
  ["keskivartalo", ["Vatsa"]],
  ["pakar", ["Pakarat"]],
  ["etureid", ["Etureidet"]],
  ["sisäreid", ["Etureidet"]],
  ["takareid", ["Takareidet"]],
  ["pohke", ["Pohkeet"]],
  ["koko keho", ["Etureidet", "Pakarat", "Rinta", "Olkapäät", "Vatsa"]],
];

/** Jos tekstistä ei löydy mitään, käytetään liikkeen lihasryhmää. */
const GROUP_REGIONS: Record<MuscleGroup, Region[]> = {
  Jalat: ["Etureidet", "Pakarat"],
  Rinta: ["Rinta"],
  Selkä: ["Selkä"],
  Olkapäät: ["Olkapäät"],
  Kädet: ["Hauikset", "Ojentajat"],
  Keskivartalo: ["Vatsa"],
  "Koko keho": ["Etureidet", "Pakarat", "Rinta", "Olkapäät", "Vatsa"],
};

function regionsOf(term: string): Region[] {
  const t = term.trim().toLowerCase();
  for (const [key, regions] of KEYWORDS) if (t.startsWith(key) || t.includes(` ${key}`)) return regions;
  return [];
}

const cache = new Map<string, Map<Region, number>>();

/** Liikkeen kohdelihakset painoineen: pääkohde 1, avustavat 0,5. */
export function exerciseTargets(slug: string): Map<Region, number> {
  const hit = cache.get(slug);
  if (hit) return hit;
  const e = exerciseBySlug(slug);
  const out = new Map<Region, number>();
  if (!e) return out;
  const terms = e.muscles.split(",").filter((t) => t.trim());
  const regions = terms.map(regionsOf);
  const hinge = (rs: Region[] | undefined) => rs?.length === 1 && (rs[0] === "Pakarat" || rs[0] === "Takareidet");
  const primary = hinge(regions[0]) && hinge(regions[1]) ? 2 : 1;
  regions.forEach((rs, i) => {
    // "Koko keho" jakaa työn usealle alueelle, joten jokainen saa puolikkaan
    const w = i < primary && rs.length === 1 ? 1 : 0.5;
    for (const r of rs) out.set(r, Math.max(out.get(r) ?? 0, w));
  });
  if (out.size === 0) for (const r of GROUP_REGIONS[e.muscleGroup]) out.set(r, 1);
  // Omat liikkeet voivat muuttua, joten niitä ei välimuisteta
  if (!slug.startsWith("oma-")) cache.set(slug, out);
  return out;
}

/** Laskee sarjat lihasalueittain. `sets` = [liike, sarjamäärä]. */
export function setsByRegion(sets: Iterable<[string, number]>): Map<Region, number> {
  const out = new Map<Region, number>(REGIONS.map((r) => [r, 0]));
  for (const [slug, n] of sets) for (const [r, w] of exerciseTargets(slug)) out.set(r, out.get(r)! + n * w);
  return out;
}

/** Viikon (ma–su) tehdyt sarjat lihasalueittain. `date` on mikä tahansa viikon päivä. */
export function weeklyRegionSets(rows: SetRow[], date: string): Map<Region, number> {
  const from = weekStart(date);
  const to = addDays(from, 7);
  return setsByRegion(rows.filter((r) => r.date >= from && r.date < to).map((r) => [r.slug, 1] as [string, number]));
}

/** Suositeltu viikkosarjamäärä: aloittelijalle riittää vähempi. */
export function targetRange(level: string | null): [number, number] {
  return level === "aloittelija" ? [6, 20] : [10, 20];
}

export type Balance = "ei" | "vahan" | "sopivasti" | "paljon";
export const BALANCE_LABEL: Record<Balance, string> = { ei: "Ei sarjoja", vahan: "Vähän", sopivasti: "Sopivasti", paljon: "Paljon" };

export function balanceOf(sets: number, [min, max]: [number, number]): Balance {
  if (sets <= 0) return "ei";
  if (sets < min) return "vahan";
  if (sets > max) return "paljon";
  return "sopivasti";
}

/** Alueet, joiden alarajaa tarkistetaan. Kädet, vatsa ja pohkeet saavat työtä myös isoista liikkeistä, joten niistä ei varoiteta vähyydestä. */
export const CHECKED_REGIONS: Region[] = ["Rinta", "Selkä", "Olkapäät", "Pakarat", "Etureidet", "Takareidet"];

export interface ProgramLike {
  weekdays: number[];
  days: { exercises: { slug: string; sets: number }[] }[];
}

/** Ohjelman suunnitellut viikkosarjat: päivät kiertävät treenipäivien mukaan. */
export function plannedWeeklySets(p: ProgramLike): Map<Region, number> {
  const perWeek = p.days.length ? Math.max(p.weekdays.length, 1) / p.days.length : 0;
  return setsByRegion(p.days.flatMap((d) => d.exercises.map((e) => [e.slug, e.sets * perWeek] as [string, number])));
}

export interface BalanceWarning {
  region: Region;
  sets: number;
  kind: "vahan" | "paljon";
}

/** Varoitukset epätasapainosta: iso lihasryhmä jää alle suosituksen tai jokin alue ylittää sen. */
export function balanceWarnings(p: ProgramLike, level: string | null): BalanceWarning[] {
  const range = targetRange(level);
  const out: BalanceWarning[] = [];
  for (const [region, sets] of plannedWeeklySets(p)) {
    const b = balanceOf(Math.round(sets), range);
    if (b === "paljon") out.push({ region, sets, kind: "paljon" });
    else if ((b === "vahan" || b === "ei") && CHECKED_REGIONS.includes(region)) out.push({ region, sets, kind: "vahan" });
  }
  return out;
}

/** Sarjojen yläraja, johon tasapainotus voi nostaa liikkeen. */
const BALANCE_MAX_SETS = 5;
const BALANCE_MIN_SETS = 2;

/**
 * Tasapainottaa ohjelman sarjamäärät suositukseen (#48): lisää sarjan liikkeeseen, jonka
 * pääkohde on vähälle jäänyt alue, ja vähentää apuliikkeestä, jos jokin alue ylittää
 * ylärajan. Muuttaa `p.days`-listan sarjoja paikallaan. Ei lisää uusia liikkeitä, joten
 * vähäisillä välineillä jokin alue voi jäädä alle; siitä näkyy varoitus ohjelmassa.
 */
export function balanceSets(p: ProgramLike, level: string | null, isMain: (dayIndex: number, slug: string) => boolean): void {
  const [min, max] = targetRange(level);
  const all = p.days.flatMap((d, di) => d.exercises.map((e) => ({ e, di })));
  for (let guard = 0; guard < 40; guard++) {
    const planned = plannedWeeklySets(p);
    const over = [...planned].filter(([, s]) => Math.round(s) > max).sort((a, b) => b[1] - a[1])[0];
    if (over) {
      const cut = all
        .filter(({ e, di }) => exerciseTargets(e.slug).get(over[0]) === 1 && !isMain(di, e.slug) && e.sets > BALANCE_MIN_SETS)
        .sort((a, b) => b.e.sets - a.e.sets)[0];
      if (cut) {
        cut.e.sets--;
        continue;
      }
    }
    const under = CHECKED_REGIONS.map((r) => [r, planned.get(r)!] as const)
      .filter(([, s]) => Math.round(s) < min)
      .sort((a, b) => a[1] - b[1]);
    let changed = false;
    for (const [region] of under) {
      const add = all
        .filter(({ e }) => exerciseTargets(e.slug).get(region) === 1 && e.sets < BALANCE_MAX_SETS)
        // Lisäys ei saa viedä toista aluetta yli ylärajan
        .filter(({ e }) => [...exerciseTargets(e.slug)].every(([r, w]) => Math.round(planned.get(r)! + w * (p.weekdays.length / p.days.length)) <= max))
        .sort((a, b) => a.e.sets - b.e.sets)[0];
      if (add) {
        add.e.sets++;
        changed = true;
        break;
      }
    }
    if (!changed) return;
  }
}
