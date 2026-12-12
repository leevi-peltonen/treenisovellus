/**
 * Sisäänrakennettu elintarvikepankki. Ravintoarvot ovat tyypillisiä arvoja per 100 g syötävää
 * osaa (kypsennetyt tuotteet kypsänä), samaa tasoa kuin Finelissä. Hiilihydraatit ilman kuitua.
 * Käyttäjän omat elintarvikkeet ovat tietokannassa (foods-taulu).
 */

export type FoodCategory = "viljat" | "maito" | "liha" | "kasviproteiini" | "hedelmat" | "kasvikset" | "rasvat" | "valmisruoat" | "muut";

export const CATEGORY_LABELS: Record<FoodCategory, string> = {
  viljat: "Viljat, leivät ja perunat",
  maito: "Maitotuotteet ja munat",
  liha: "Liha ja kala",
  kasviproteiini: "Palkokasvit ja kasviproteiinit",
  hedelmat: "Hedelmät ja marjat",
  kasvikset: "Kasvikset",
  rasvat: "Rasvat, pähkinät ja siemenet",
  valmisruoat: "Valmisruoat ja leivonnaiset",
  muut: "Muut",
};

export const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS) as FoodCategory[];

export interface Food {
  key: string;
  name: string;
  category: FoodCategory;
  /** Per 100 g. */
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Tavallinen annos, esim. 1 kpl = 60 g. */
  portion?: { g: number; name: string };
  /** Kappaletavara: ateriasuunnitelma pyöristää kokonaisiin kappaleisiin. */
  countable?: boolean;
  /** Sopii kasvisruokavalioon (maito ja munat sallittu). */
  veg: boolean;
  custom?: boolean;
  /** Finelin aineistosta tuotu (ks. `diet/fineli.ts`). */
  source?: "fineli";
  /** Allergeeniryhmät (vain sovelluksen omat elintarvikkeet, ks. `ALLERGEN_FOODS`). */
  allergens?: Allergen[];
  /** Kallis ruoka, jonka "Jätä kalliit ruoat pois" -asetus korvaa (ks. `PRICEY_FOODS`). */
  pricey?: boolean;
  /** Korvausryhmä: ruoka korvataan vain saman ryhmän ruoalla (ks. `SUBSTITUTE_GROUPS`). */
  group?: string;
  /** Kaupan pakkaus: `g` syötävänä (kypsänä) painona ja `label` kaupan merkintä, esim. pussi 400 g pastaa ≈ 1 000 g keitettynä. */
  pack?: { g: number; label: string };
}

export type Allergen = "maito" | "kananmuna" | "gluteeni" | "pahkinat" | "maapahkina" | "kala" | "ayriaiset" | "soija" | "seesami";

export const ALLERGEN_LABELS: Record<Allergen, string> = {
  maito: "Maito",
  kananmuna: "Kananmuna",
  gluteeni: "Gluteeni (vehnä, ruis, ohra, tavallinen kaura)",
  pahkinat: "Pähkinät ja mantelit",
  maapahkina: "Maapähkinä",
  kala: "Kala",
  ayriaiset: "Äyriäiset",
  soija: "Soija",
  seesami: "Seesami",
};

export const ALLERGENS = Object.keys(ALLERGEN_LABELS) as Allergen[];

/**
 * Mitkä sovelluksen elintarvikkeet sisältävät allergeenia. Valmistuotteissa (lihapullat,
 * piirakat, patukat) merkintä on tyypillisen tuotteen mukaan, koska resepti vaihtelee.
 */
const ALLERGEN_FOODS: Record<Allergen, string[]> = {
  maito: [
    "maito-rasvaton", "maito-kevyt", "jogurtti", "turkkilainen-jogurtti", "rahka", "proteiinirahka", "skyr", "raejuusto",
    "juusto-17", "juusto-28", "feta", "mozzarella", "ruokakerma", "voi", "proteiinijauhe", "proteiinipatukka",
    "karjalanpiirakka", "maksalaatikko", "pakastepizza", "lihapullat",
  ],
  kananmuna: ["kananmuna", "munanvalkuainen", "lihapullat", "maksalaatikko"],
  gluteeni: [
    "kaurahiutale", "ruisleipa", "nakkileipa", "paahtoleipa", "grahamsampyla", "tortilla", "mysli", "granola", "pasta",
    "tajyvapasta", "couscous", "bulgur", "kaurajuoma", "kaurajogurtti", "kaurakerma", "karjalanpiirakka", "pakastepizza",
    "lihapullat", "makkara", "proteiinipatukka",
  ],
  pahkinat: ["mantelit", "pahkinasekoitus"],
  maapahkina: ["maapahkinavoi", "pahkinasekoitus"],
  kala: ["lohi", "seiti", "tonnikala"],
  ayriaiset: ["katkarapu"],
  soija: ["soijajuoma", "soijajogurtti", "tofu", "soijarouhe"],
  seesami: ["hummus"],
};

/** Kilohinnaltaan selvästi muita kalliimmat ruoat (Suomen kauppojen tavallinen hintataso). */
const PRICEY_FOODS = new Set([
  "nautapihvi", "lohi", "katkarapu", "kvinoa", "mantelit", "pahkinasekoitus", "avokado", "viinirypale", "proteiinipatukka", "tumma-suklaa",
]);

/**
 * Korvausryhmät: ruoka korvataan vain saman ryhmän ruoalla (esim. kalan tilalle kalaa eikä
 * makkaraa). Ryhmä voi ylittää ruokaryhmän rajan, kuten tomaattikastikkeet. Kasvikset korvautuvat
 * toisillaan; muille ilman ryhmää ei ole korvaajaa (esim. karjalanpiirakka, proteiinipatukka).
 */
const SUBSTITUTE_GROUPS: Record<string, string[]> = {
  leipa: ["ruisleipa", "nakkileipa", "paahtoleipa", "grahamsampyla", "tortilla", "riisikakku", "gluteeniton-leipa"],
  aamiaisvilja: ["kaurahiutale", "gluteeniton-kaura", "mysli", "granola"],
  lisuke: ["riisi", "tajyvariisi", "pasta", "tajyvapasta", "peruna", "bataatti", "kvinoa", "couscous", "bulgur"],
  maitojuoma: ["maito-rasvaton", "maito-kevyt", "kaurajuoma", "soijajuoma"],
  lusikoitava: ["jogurtti", "turkkilainen-jogurtti", "rahka", "proteiinirahka", "skyr", "raejuusto", "kaurajogurtti", "soijajogurtti"],
  juusto: ["juusto-17", "juusto-28", "feta", "mozzarella"],
  kerma: ["ruokakerma", "kaurakerma"],
  muna: ["kananmuna", "munanvalkuainen"],
  liha: ["broileri", "broilerisuikale", "jauheliha", "nautapihvi", "possu", "lihapullat", "makkara"],
  leikkele: ["kalkkunaleike", "kinkkuleike"],
  kala: ["lohi", "seiti", "tonnikala"],
  kasviproteiini: ["tofu", "soijarouhe", "kikherne", "linssit", "kidneypapu"],
  hedelma: ["banaani", "omena", "appelsiini", "paaryna", "viinirypale"],
  marja: ["mustikka", "mansikka", "marjasekoitus"],
  tomaattikastike: ["tomaattimurska", "pastakastike"],
  oljy: ["rypsioljy", "oliivioljy", "levite", "voi"],
  pahkina: ["mantelit", "pahkinasekoitus", "auringonkukansiemen", "maapahkinavoi"],
  proteiinijauheet: ["proteiinijauhe", "kasviproteiinijauhe"],
};

/**
 * Tavalliset suomalaiset pakkauskoot. Paino on syötävänä, kuten muutkin määrät: pussi kuivaa
 * pastaa (400 g) on keitettynä noin kilo ja rasia raakaa jauhelihaa (400 g) kypsänä noin 300 g.
 * Satsiruokien reseptit (`diet/meals.ts`) on mitoitettu näillä.
 */
const PACKS: Record<string, [g: number, label: string]> = {
  pasta: [1000, "pussi 400 g"],
  tajyvapasta: [1000, "pussi 400 g"],
  riisi: [2500, "pussi 1 kg"],
  tajyvariisi: [2500, "pussi 1 kg"],
  peruna: [1000, "pussi 1 kg"],
  "maito-rasvaton": [1000, "tölkki 1 l"],
  "maito-kevyt": [1000, "tölkki 1 l"],
  rahka: [250, "purkki 250 g"],
  raejuusto: [200, "purkki 200 g"],
  "juusto-17": [450, "pala 450 g"],
  ruokakerma: [200, "tölkki 2 dl"],
  jauheliha: [300, "rasia 400 g"],
  broileri: [340, "rasia 450 g"],
  seiti: [400, "pakaste 400 g"],
  tonnikala: [130, "tölkki 185 g"],
  lihapullat: [400, "pussi 400 g"],
  tofu: [250, "paketti 250 g"],
  soijarouhe: [200, "pussi 200 g"],
  kikherne: [240, "tölkki 400 g"],
  linssit: [1250, "pussi 500 g"],
  wokkivihannes: [500, "pussi 500 g"],
  herne: [500, "pussi 500 g"],
  tomaattimurska: [390, "tölkki 390 g"],
  pastakastike: [500, "purkki 500 g"],
};

const allergensOf = (key: string) => ALLERGENS.filter((a) => ALLERGEN_FOODS[a].includes(key));
const groupOf = (key: string, category: FoodCategory) =>
  Object.keys(SUBSTITUTE_GROUPS).find((g) => SUBSTITUTE_GROUPS[g].includes(key)) ?? (category === "kasvikset" ? category : key);

type Portion = [g: number, name: string];

function f(
  key: string,
  name: string,
  category: FoodCategory,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  portion?: Portion,
  countable = false,
): Food {
  return {
    key,
    name,
    category,
    kcal,
    protein,
    carbs,
    fat,
    portion: portion ? { g: portion[0], name: portion[1] } : undefined,
    countable,
    veg: category !== "liha",
    allergens: allergensOf(key),
    pricey: PRICEY_FOODS.has(key),
    group: groupOf(key, category),
    pack: PACKS[key] ? { g: PACKS[key][0], label: PACKS[key][1] } : undefined,
  };
}

export const FOODS: Food[] = [
  // Viljat, leivät ja perunat
  f("kaurahiutale", "Kaurahiutale", "viljat", 370, 13, 58, 7, [40, "dl"]),
  f("ruisleipa", "Ruisleipä", "viljat", 225, 8, 38, 2.5, [35, "viipale"], true),
  f("nakkileipa", "Näkkileipä, ruis", "viljat", 335, 10, 62, 2, [12, "pala"], true),
  f("paahtoleipa", "Paahtoleipä, kauraa", "viljat", 255, 9, 44, 4, [30, "viipale"], true),
  f("gluteeniton-leipa", "Gluteeniton leipä", "viljat", 240, 4, 40, 6, [35, "viipale"], true),
  f("grahamsampyla", "Grahamsämpylä", "viljat", 250, 9, 43, 4.5, [60, "kpl"], true),
  f("tortilla", "Tortilla, vehnä", "viljat", 300, 8, 50, 7, [40, "kpl"], true),
  f("gluteeniton-kaura", "Kaurahiutale, gluteeniton", "viljat", 370, 13, 58, 7, [40, "dl"]),
  f("mysli", "Mysli", "viljat", 375, 9, 63, 8, [30, "dl"]),
  f("granola", "Granola", "viljat", 450, 10, 60, 18, [30, "dl"]),
  f("riisikakku", "Riisikakku", "viljat", 385, 8, 80, 3, [8, "kpl"], true),
  f("riisi", "Riisi, keitetty", "viljat", 130, 2.7, 28, 0.3, [150, "annos"]),
  f("tajyvariisi", "Täysjyväriisi, keitetty", "viljat", 125, 2.8, 25, 1, [150, "annos"]),
  f("pasta", "Pasta, keitetty", "viljat", 140, 5, 28, 0.8, [180, "annos"]),
  f("tajyvapasta", "Täysjyväpasta, keitetty", "viljat", 135, 5.5, 25, 1, [180, "annos"]),
  f("peruna", "Peruna, keitetty", "viljat", 75, 1.8, 16, 0.1, [70, "kpl"]),
  f("bataatti", "Bataatti, uunissa", "viljat", 90, 2, 20, 0.1, [150, "annos"]),
  f("kvinoa", "Kvinoa, keitetty", "viljat", 120, 4.4, 21, 1.9, [150, "annos"]),
  f("couscous", "Couscous, keitetty", "viljat", 112, 3.8, 23, 0.2, [150, "annos"]),
  f("bulgur", "Bulgur, keitetty", "viljat", 85, 3, 18, 0.2, [150, "annos"]),

  // Maitotuotteet ja munat
  f("maito-rasvaton", "Maito, rasvaton", "maito", 35, 3.4, 4.8, 0.1, [200, "lasi"]),
  f("maito-kevyt", "Kevytmaito 1,5 %", "maito", 46, 3.4, 4.8, 1.5, [200, "lasi"]),
  f("kaurajuoma", "Kaurajuoma", "maito", 45, 1, 6.5, 1.5, [200, "lasi"]),
  f("soijajuoma", "Soijajuoma", "maito", 40, 3.3, 2.5, 1.8, [200, "lasi"]),
  f("kaurajogurtti", "Kaurajogurtti, maustamaton", "maito", 60, 1.5, 6.5, 3, [150, "annos"]),
  f("soijajogurtti", "Soijajogurtti, maustamaton", "maito", 50, 4, 2, 2.3, [150, "annos"]),
  f("jogurtti", "Maustamaton jogurtti 2 %", "maito", 60, 4, 5, 2, [150, "annos"]),
  f("turkkilainen-jogurtti", "Turkkilainen jogurtti 10 %", "maito", 120, 5, 4, 10, [150, "annos"]),
  f("rahka", "Maitorahka, rasvaton", "maito", 65, 12, 3.5, 0.3, [250, "purkki"]),
  f("proteiinirahka", "Proteiinirahka, maustettu", "maito", 70, 10, 6, 0.4, [175, "purkki"]),
  f("skyr", "Skyr, maustamaton", "maito", 63, 11, 4, 0.2, [150, "annos"]),
  f("raejuusto", "Raejuusto", "maito", 95, 12.5, 2.5, 4, [200, "purkki"]),
  f("juusto-17", "Juusto 17 %", "maito", 275, 30, 0, 17, [10, "siivu"]),
  f("juusto-28", "Juusto 28 %", "maito", 360, 26, 0, 28, [10, "siivu"]),
  f("feta", "Fetajuusto", "maito", 265, 14, 1, 22, [30, "annos"]),
  f("mozzarella", "Mozzarella", "maito", 250, 18, 1, 19, [30, "annos"]),
  f("ruokakerma", "Ruokakerma 15 %", "maito", 160, 3, 4, 15, [100, "dl"]),
  f("kaurakerma", "Kaurakerma", "maito", 150, 1, 6, 13, [100, "dl"]),
  f("kananmuna", "Kananmuna", "maito", 140, 12.5, 0.3, 10, [60, "kpl"], true),
  f("munanvalkuainen", "Kananmunanvalkuainen", "maito", 47, 10.5, 0.7, 0.1, [30, "kpl"]),

  // Liha ja kala
  f("broileri", "Broilerin rintafilee, kypsä", "liha", 155, 30, 0, 3.5, [150, "annos"]),
  f("broilerisuikale", "Broilerin suikale, maustettu, kypsä", "liha", 150, 25, 2, 4.5, [150, "annos"]),
  f("jauheliha", "Naudan jauheliha 10 %, kypsä", "liha", 215, 27, 0, 12, [120, "annos"]),
  f("nautapihvi", "Naudan ulkofilee, kypsä", "liha", 190, 30, 0, 7, [150, "annos"]),
  f("possu", "Porsaan ulkofilee, kypsä", "liha", 150, 28, 0, 4, [150, "annos"]),
  f("kalkkunaleike", "Kalkkunaleike", "liha", 100, 18, 2, 2, [10, "siivu"]),
  f("kinkkuleike", "Kinkkuleike", "liha", 110, 18, 2, 3, [10, "siivu"]),
  f("makkara", "Lenkkimakkara", "liha", 230, 11, 5, 18, [100, "annos"]),
  f("lohi", "Lohi, uunissa", "liha", 210, 23, 0, 13, [140, "annos"]),
  f("seiti", "Seiti, kypsä", "liha", 100, 22, 0, 1, [150, "annos"]),
  f("tonnikala", "Tonnikala vedessä, valutettu", "liha", 110, 25, 0, 1, [130, "tölkki"]),
  f("katkarapu", "Katkarapu", "liha", 80, 18, 0, 1, [100, "annos"]),
  f("lihapullat", "Lihapullat, kypsä", "liha", 220, 15, 7, 15, [20, "kpl"]),

  // Palkokasvit ja kasviproteiinit
  f("tofu", "Tofu", "kasviproteiini", 125, 13, 2, 7.5, [100, "annos"]),
  f("soijarouhe", "Soijarouhe, kuiva", "kasviproteiini", 300, 50, 18, 1.5, [40, "annos"]),
  f("kikherne", "Kikherne, keitetty", "kasviproteiini", 140, 8, 20, 2.5, [100, "dl"]),
  f("linssit", "Punaiset linssit, keitetty", "kasviproteiini", 115, 8, 18, 0.5, [100, "dl"]),
  f("kidneypapu", "Kidneypapu, keitetty", "kasviproteiini", 100, 7, 14, 0.5, [100, "dl"]),
  f("hummus", "Hummus", "kasviproteiini", 240, 7, 14, 17, [30, "rkl"]),

  // Hedelmät ja marjat
  f("banaani", "Banaani", "hedelmat", 95, 1.2, 21, 0.3, [120, "kpl"], true),
  f("omena", "Omena", "hedelmat", 50, 0.3, 11, 0.2, [150, "kpl"], true),
  f("appelsiini", "Appelsiini", "hedelmat", 45, 0.9, 9.5, 0.2, [150, "kpl"], true),
  f("paaryna", "Päärynä", "hedelmat", 50, 0.4, 11, 0.1, [170, "kpl"], true),
  f("viinirypale", "Viinirypäle", "hedelmat", 70, 0.6, 16, 0.2, [100, "annos"]),
  f("mustikka", "Mustikka", "hedelmat", 45, 0.7, 7.5, 0.6, [70, "dl"]),
  f("mansikka", "Mansikka", "hedelmat", 35, 0.7, 6.5, 0.4, [70, "dl"]),
  f("marjasekoitus", "Marjasekoitus, pakaste", "hedelmat", 40, 1, 7, 0.5, [70, "dl"]),
  f("rusinat", "Rusinat", "hedelmat", 300, 3, 70, 0.5, [20, "rkl"]),

  // Kasvikset
  f("tomaatti", "Tomaatti", "kasvikset", 20, 0.9, 3, 0.2, [80, "kpl"]),
  f("kurkku", "Kurkku", "kasvikset", 12, 0.6, 2, 0.1, [50, "annos"]),
  f("paprika", "Paprika", "kasvikset", 30, 1, 5, 0.3, [150, "kpl"]),
  f("salaatti", "Salaattisekoitus", "kasvikset", 15, 1.2, 2, 0.2, [40, "annos"]),
  f("parsakaali", "Parsakaali, keitetty", "kasvikset", 30, 3, 3, 0.4, [100, "annos"]),
  f("kukkakaali", "Kukkakaali, keitetty", "kasvikset", 25, 2, 3, 0.3, [100, "annos"]),
  f("porkkana", "Porkkana", "kasvikset", 35, 0.7, 7, 0.2, [60, "kpl"]),
  f("sipuli", "Sipuli", "kasvikset", 35, 1, 7, 0.1, [60, "kpl"]),
  f("wokkivihannes", "Wokkivihannekset, pakaste", "kasvikset", 40, 2, 6, 0.5, [150, "annos"]),
  f("kesakurpitsa", "Kesäkurpitsa", "kasvikset", 18, 1.2, 2.5, 0.3, [100, "annos"]),
  f("pinaatti", "Pinaatti", "kasvikset", 20, 2.5, 1, 0.4, [50, "annos"]),
  f("herne", "Herne, pakaste", "kasvikset", 70, 5.5, 9, 0.5, [70, "dl"]),
  f("maissi", "Maissi", "kasvikset", 90, 3, 17, 1.5, [70, "dl"]),
  f("herkkusieni", "Herkkusieni", "kasvikset", 22, 3, 0.5, 0.3, [70, "annos"]),
  f("avokado", "Avokado", "kasvikset", 200, 2, 1.5, 20, [140, "kpl"]),
  f("tomaattimurska", "Tomaattimurska", "kasvikset", 25, 1.3, 4, 0.2, [390, "tölkki"]),

  // Rasvat, pähkinät ja siemenet
  f("rypsioljy", "Rypsiöljy", "rasvat", 880, 0, 0, 100, [14, "rkl"]),
  f("oliivioljy", "Oliiviöljy", "rasvat", 880, 0, 0, 100, [14, "rkl"]),
  f("levite", "Kasvirasvalevite 60 %", "rasvat", 540, 0.2, 0.5, 60, [5, "nokare"]),
  f("voi", "Voi", "rasvat", 720, 0.6, 0.6, 81, [5, "nokare"]),
  f("maapahkinavoi", "Maapähkinävoi", "rasvat", 600, 25, 13, 50, [15, "rkl"]),
  f("mantelit", "Mantelit", "rasvat", 600, 21, 9, 52, [25, "kourallinen"]),
  f("pahkinasekoitus", "Pähkinäsekoitus", "rasvat", 620, 18, 12, 55, [25, "kourallinen"]),
  f("auringonkukansiemen", "Auringonkukansiemen", "rasvat", 590, 21, 12, 51, [10, "rkl"]),

  // Valmisruoat ja leivonnaiset
  f("karjalanpiirakka", "Karjalanpiirakka", "valmisruoat", 220, 6, 38, 5, [55, "kpl"], true),
  f("maksalaatikko", "Maksalaatikko", "valmisruoat", 120, 4.5, 16, 4, [300, "annos"]),
  f("pakastepizza", "Pizza, pakaste", "valmisruoat", 240, 10, 28, 9, [350, "kpl"]),
  f("pastakastike", "Tomaattinen pastakastike", "valmisruoat", 60, 1.5, 8, 2, [100, "annos"]),

  // Muut
  f("proteiinijauhe", "Heraproteiinijauhe", "muut", 380, 75, 8, 6, [30, "annos"]),
  f("kasviproteiinijauhe", "Herneproteiinijauhe", "muut", 380, 80, 3, 6, [30, "annos"]),
  f("proteiinipatukka", "Proteiinipatukka", "muut", 360, 33, 30, 12, [55, "kpl"], true),
  f("tumma-suklaa", "Tumma suklaa 70 %", "muut", 570, 8, 35, 41, [20, "pala"]),
  f("hunaja", "Hunaja", "muut", 320, 0.4, 80, 0, [10, "tl"]),
  f("appelsiinimehu", "Appelsiinitäysmehu", "muut", 45, 0.7, 10, 0.1, [200, "lasi"]),
];

const BY_KEY = new Map(FOODS.map((x) => [x.key, x]));

/** Sisäänrakennettu elintarvike avaimella. */
export const builtinFood = (key: string) => BY_KEY.get(key);

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

/** Ravintoarvot grammamäärälle. */
export function macrosFor(food: Pick<Food, "kcal" | "protein" | "carbs" | "fat">, grams: number): Macros {
  const k = grams / 100;
  return { kcal: food.kcal * k, protein: food.protein * k, carbs: food.carbs * k, fat: food.fat * k };
}

export function addMacros(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat };
}

export const sumMacros = (list: Macros[]) => list.reduce(addMacros, ZERO);

/**
 * Haku: kaikki hakusanan osat löytyvät nimestä, kirjainkoosta riippumatta. Omat ja sovelluksen
 * valmiit elintarvikkeet tulevat ennen Finelin tuhansia rivejä, ja kummassakin ensin nimet,
 * jotka alkavat hakusanalla.
 */
export function searchFoods(foods: Food[], query: string): Food[] {
  const parts = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!parts.length) return foods;
  const rank = (x: Food) => (x.source === "fineli" ? 2 : 0) + (x.name.toLowerCase().startsWith(parts[0]) ? 0 : 1);
  return foods.filter((x) => parts.every((p) => x.name.toLowerCase().includes(p))).sort((a, b) => rank(a) - rank(b));
}
