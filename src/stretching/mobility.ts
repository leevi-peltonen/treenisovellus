/**
 * Liikkuvuustestit (#64): yksinkertaiset itsetestit, joiden vastaukset muuttuvat
 * venyttelygeneraattorin aluepainotuksiksi. Testit ovat suuntaa antavia, eivät diagnoosi.
 */
import { getDb } from "../db";
import { addDays, daysBetween, todayIso } from "../training/dates";
import type { StretchArea } from "../data/stretches";
import { DESK_EMPHASIS } from "./generator";

export interface MobilityOption {
  id: string;
  label: string;
  /** Painotus alueille: suurempi = kireämpi. */
  weights: Partial<Record<StretchArea, number>>;
}

export interface MobilityTest {
  id: string;
  name: string;
  /** Mitä testi kertoo. */
  about: string;
  steps: string[];
  question: string;
  options: MobilityOption[];
  /** Avain tiedostoon src/anim/stretchAnimations.ts */
  animation: string;
}

export const MOBILITY_TESTS: MobilityTest[] = [
  {
    id: "thomas",
    name: "Thomasin testi",
    about: "Lonkankoukistajat ja etureidet",
    steps: [
      "Istu tukevan pöydän, sängyn tai penkin päätyyn ja käy selinmakuulle.",
      "Halaa toinen polvi rintaan niin, että alaselkä painuu alustaa vasten.",
      "Anna toisen jalan roikkua rennosti alustan reunan yli. Tee testi molemmille jaloille.",
    ],
    question: "Mitä roikkuvalle jalalle tapahtuu?",
    options: [
      { id: "normaali", label: "Reisi lepää alustalla ja polvi on koukussa", weights: {} },
      { id: "reisi-koholla", label: "Reisi jää koholle alustasta", weights: { "Lonkka ja lantio": 2 } },
      { id: "polvi-suoristuu", label: "Polvi suoristuu (sääri nousee eteen)", weights: { Etureidet: 2 } },
      { id: "molemmat", label: "Reisi jää koholle ja polvi suoristuu", weights: { "Lonkka ja lantio": 2, Etureidet: 2 } },
    ],
    animation: "testi-thomas",
  },
  {
    id: "seina",
    name: "Lantion asento seinää vasten",
    about: "Lantion etu- tai taakse kallistuma",
    steps: [
      "Seiso selkä seinää vasten: kantapäät noin 5 cm seinästä, pakarat, lapaluut ja takaraivo seinässä.",
      "Seiso rennosti, älä yritä korjata asentoa.",
      "Työnnä kämmen alaselän ja seinän väliin.",
    ],
    question: "Paljonko alaselän ja seinän väliin jää tilaa?",
    options: [
      { id: "kammen", label: "Kämmen mahtuu juuri ja juuri", weights: {} },
      { id: "enemman", label: "Enemmän kuin kämmen (melkein nyrkki)", weights: { "Lonkka ja lantio": 1, Alaselkä: 1 } },
      { id: "ei-mahdu", label: "Kämmen ei mahdu", weights: { Takareidet: 1 } },
    ],
    animation: "testi-seina",
  },
  {
    id: "jalan-nosto",
    name: "Suoran jalan nosto",
    about: "Takareidet",
    steps: [
      "Makaa selällään jalat suorina.",
      "Nosta toinen jalka suorana ylös niin korkealle kuin pääset ilman, että toinen jalka nousee.",
      "Arvioi kulma lattiasta. Tee molemmille jaloille.",
    ],
    question: "Kuinka korkealle jalka nousee?",
    options: [
      { id: "yli-80", label: "Lähes pystyyn (yli 80°)", weights: {} },
      { id: "70-80", label: "Noin 70–80°", weights: { Takareidet: 1 } },
      { id: "alle-70", label: "Alle 70°", weights: { Takareidet: 2, Pohkeet: 1 } },
    ],
    animation: "testi-jalan-nosto",
  },
  {
    id: "kadet-ylos",
    name: "Kädet ylös seinää vasten",
    about: "Olkapäät ja rintaranka",
    steps: [
      "Seiso selkä seinää vasten polvet hieman koukussa ja alaselkä lähellä seinää.",
      "Nosta suorat kädet eteen ja ylös kohti seinää peukalot edellä.",
      "Älä anna alaselän irrota seinästä.",
    ],
    question: "Ylettyvätkö peukalot seinään?",
    options: [
      { id: "kyllä", label: "Kyllä, helposti", weights: {} },
      { id: "melkein", label: "Melkein, alaselkä haluaa notkistua", weights: { Rintaranka: 1, "Rinta ja olkapäät": 1 } },
      { id: "ei", label: "Eivät, kädet jäävät selvästi seinästä", weights: { Rintaranka: 2, "Rinta ja olkapäät": 2 } },
    ],
    animation: "testi-kadet-ylos",
  },
  {
    id: "niska",
    name: "Niskan asento ja liike",
    about: "Niska ja pään asento",
    steps: [
      "Istu ryhdikkäästi. Vedä leukaa suoraan taakse (leuan sisäänveto) ja palauta.",
      "Käännä päätä rauhallisesti kumpaankin suuntaan.",
    ],
    question: "Miltä liike tuntui?",
    options: [
      { id: "vapaa", label: "Sisäänveto onnistuu ja leuka kääntyy lähes olkapään kohdalle", weights: {} },
      { id: "jaykka", label: "Jäykkä toiseen tai molempiin suuntiin", weights: { Niska: 2 } },
      { id: "vaikea", label: "Sisäänveto on vaikea, pää on tottunut eteen", weights: { Niska: 2, Rintaranka: 1 } },
    ],
    animation: "testi-niska",
  },
];

export type MobilityAnswers = Record<string, string>;

export interface MobilityResult {
  id: number;
  date: string;
  answers: MobilityAnswers;
}

/** Vastauksista alueiden painotukset (0–3). */
export function weightsFromAnswers(answers: MobilityAnswers): Partial<Record<StretchArea, number>> {
  const out: Partial<Record<StretchArea, number>> = {};
  for (const t of MOBILITY_TESTS) {
    const opt = t.options.find((o) => o.id === answers[t.id]);
    for (const [area, w] of Object.entries(opt?.weights ?? {}) as [StretchArea, number][]) out[area] = Math.min(3, (out[area] ?? 0) + w);
  }
  return out;
}

/** Istumatyön oletuspainotus, kun testiä ei ole tehty. */
export const DEFAULT_WEIGHTS: Partial<Record<StretchArea, number>> = Object.fromEntries(DESK_EMPHASIS.map((a) => [a, 1]));

/** Viittaavatko lonkankoukistajat ja lantion asento yhdessä etukallistumaan. */
export function suggestsAnteriorTilt(answers: MobilityAnswers): boolean {
  const hip = answers.thomas === "reisi-koholla" || answers.thomas === "molemmat";
  return hip && answers.seina === "enemman";
}

/** Uusintatestin väli. */
export const RETEST_DAYS = 28;

export function retestDue(last: Pick<MobilityResult, "date"> | null, today: string): boolean {
  return !last || daysBetween(last.date, today) >= RETEST_DAYS;
}

export function nextTestDate(last: Pick<MobilityResult, "date">): string {
  return addDays(last.date, RETEST_DAYS);
}

/** Muutos edelliseen: alueet, jotka paranivat tai heikkenivät. */
export function compareResults(prev: MobilityAnswers, next: MobilityAnswers): { area: StretchArea; change: number }[] {
  const a = weightsFromAnswers(prev);
  const b = weightsFromAnswers(next);
  const areas = new Set([...Object.keys(a), ...Object.keys(b)] as StretchArea[]);
  return [...areas].map((area) => ({ area, change: (b[area] ?? 0) - (a[area] ?? 0) })).filter((x) => x.change !== 0);
}

// --- Tietokanta ---------------------------------------------------------------------

export async function saveMobilityResult(answers: MobilityAnswers): Promise<void> {
  await (await getDb()).execute("INSERT INTO mobility_tests (date, answers) VALUES ($1, $2)", [todayIso(), JSON.stringify(answers)]);
}

/** Testitulokset uusimmasta vanhimpaan. */
export async function listMobilityResults(): Promise<MobilityResult[]> {
  const rows = await (await getDb()).select<{ id: number; date: string; answers: string }[]>("SELECT id, date, answers FROM mobility_tests ORDER BY date DESC, id DESC");
  return rows.map((r) => ({ id: r.id, date: r.date, answers: JSON.parse(r.answers) as MobilityAnswers }));
}

/** Viimeisimmän testin painotukset, tai istumatyön oletus. Selaimessa ilman tietokantaa oletus. */
export async function latestWeights(): Promise<Partial<Record<StretchArea, number>>> {
  try {
    const [last] = await listMobilityResults();
    return last ? weightsFromAnswers(last.answers) : DEFAULT_WEIGHTS;
  } catch {
    return DEFAULT_WEIGHTS;
  }
}
