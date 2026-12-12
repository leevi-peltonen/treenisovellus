/**
 * Ateriapankki, josta ateriasuunnitelma kootaan. Grammamäärät ovat perusannos, jonka
 * suunnittelija skaalaa käyttäjän kaloritavoitteeseen.
 */
import type { Slot } from "./calc";

/** Ruokarajoitusten takia tehty korvaus (elintarvikkeiden avaimet), ks. `diet/filter.ts`. */
export interface Swap {
  from: string;
  to: string;
}

export interface MealDef {
  key: string;
  name: string;
  slots: Slot[];
  /** [elintarvikkeen avain, grammat] */
  items: [string, number][];
  /** Korvatut ruoat, kun ateria on muokattu ruokarajoitusten mukaan. */
  swaps?: Swap[];
}

const AAMU: Slot[] = ["aamupala", "iltapala"];
const RUOKA: Slot[] = ["lounas", "paivallinen"];
const VALI: Slot[] = ["valipala", "iltapala"];

export const MEALS: MealDef[] = [
  // Aamu- ja iltapalat
  {
    key: "puuro-marjat-rahka",
    name: "Kaurapuuro, marjat ja rahka",
    slots: AAMU,
    items: [["kaurahiutale", 60], ["mustikka", 80], ["rahka", 150]],
  },
  {
    key: "rahka-marjat-mysli",
    name: "Rahka-marjakulho myslillä",
    slots: [...AAMU, "valipala"],
    items: [["rahka", 200], ["marjasekoitus", 100], ["mysli", 40]],
  },
  {
    key: "ruisleipa-muna-juusto",
    name: "Ruisleivät, kananmunat ja juusto",
    slots: AAMU,
    items: [["ruisleipa", 70], ["levite", 5], ["juusto-17", 20], ["kananmuna", 120], ["tomaatti", 60], ["kurkku", 50]],
  },
  {
    key: "munakas-kinkku",
    name: "Kinkkumunakas ja ruisleipä",
    slots: ["aamupala"],
    items: [["kananmuna", 180], ["kinkkuleike", 30], ["paprika", 50], ["ruisleipa", 35]],
  },
  {
    key: "smoothie",
    name: "Marja-banaanismoothie",
    slots: [...AAMU, "valipala"],
    items: [["banaani", 120], ["marjasekoitus", 100], ["maito-rasvaton", 200], ["proteiinijauhe", 30], ["kaurahiutale", 20]],
  },
  {
    key: "skyr-granola",
    name: "Skyr, granola ja mansikat",
    slots: [...AAMU, "valipala"],
    items: [["skyr", 200], ["granola", 40], ["mansikka", 100]],
  },
  {
    key: "raejuustoleivat",
    name: "Raejuustoleivät",
    slots: ["aamupala", "valipala", "iltapala"],
    items: [["ruisleipa", 70], ["raejuusto", 100], ["kurkku", 50], ["tomaatti", 50]],
  },
  {
    key: "karjalanpiirakat",
    name: "Karjalanpiirakat ja kananmuna",
    slots: ["aamupala", "iltapala"],
    items: [["karjalanpiirakka", 110], ["kananmuna", 60], ["voi", 5], ["maito-rasvaton", 200]],
  },
  {
    key: "raejuustokulho",
    name: "Raejuusto, mustikat ja maapähkinävoi",
    slots: VALI,
    items: [["raejuusto", 200], ["mustikka", 100], ["maapahkinavoi", 15]],
  },

  // Lounaat ja päivälliset
  {
    key: "broileri-riisi",
    name: "Broileri, riisi ja wokkivihannekset",
    slots: RUOKA,
    items: [["broileri", 150], ["riisi", 200], ["wokkivihannes", 150], ["rypsioljy", 7]],
  },
  {
    key: "jauhelihapasta",
    name: "Jauhelihakastike ja täysjyväpasta",
    slots: RUOKA,
    items: [["jauheliha", 120], ["tajyvapasta", 200], ["tomaattimurska", 150], ["sipuli", 30], ["juusto-17", 15]],
  },
  {
    key: "lohi-peruna",
    name: "Uunilohi, peruna ja salaatti",
    slots: RUOKA,
    items: [["lohi", 140], ["peruna", 250], ["salaatti", 60], ["tomaatti", 60], ["kurkku", 50], ["oliivioljy", 7]],
  },
  {
    key: "broileri-bataatti",
    name: "Broileri, bataatti ja parsakaali",
    slots: RUOKA,
    items: [["broileri", 140], ["bataatti", 250], ["parsakaali", 150], ["oliivioljy", 7]],
  },
  {
    key: "tofu-kikhernecurry",
    name: "Tofu-kikhernecurry ja riisi",
    slots: RUOKA,
    items: [["tofu", 100], ["kikherne", 150], ["tomaattimurska", 150], ["ruokakerma", 50], ["wokkivihannes", 100], ["riisi", 150]],
  },
  {
    key: "linssikeitto",
    name: "Linssikeitto ja juustoleipä",
    slots: RUOKA,
    items: [["linssit", 200], ["peruna", 100], ["porkkana", 60], ["sipuli", 30], ["tomaattimurska", 100], ["ruisleipa", 35], ["juusto-17", 20]],
  },
  {
    key: "tonnikalapasta",
    name: "Tonnikalapasta",
    slots: RUOKA,
    items: [["tonnikala", 130], ["pasta", 200], ["pastakastike", 100], ["herne", 50]],
  },
  {
    key: "kanatortillat",
    name: "Kanatortillat",
    slots: RUOKA,
    items: [["tortilla", 80], ["broilerisuikale", 120], ["maissi", 40], ["salaatti", 30], ["tomaatti", 50], ["juusto-17", 20], ["jogurtti", 30]],
  },
  {
    key: "possu-peruna",
    name: "Porsaanfilee, peruna ja parsakaali",
    slots: RUOKA,
    items: [["possu", 150], ["peruna", 250], ["parsakaali", 150], ["ruokakerma", 40]],
  },
  {
    key: "tofuwokki",
    name: "Tofuwokki ja riisi",
    slots: RUOKA,
    items: [["tofu", 200], ["wokkivihannes", 200], ["riisi", 150], ["rypsioljy", 10]],
  },
  {
    key: "kalakeitto",
    name: "Kalakeitto ja ruisleipä",
    slots: RUOKA,
    items: [["seiti", 150], ["peruna", 200], ["porkkana", 60], ["sipuli", 30], ["ruokakerma", 60], ["ruisleipa", 35]],
  },
  {
    key: "kanasalaatti",
    name: "Kana-fetasalaatti ja ruisleipä",
    slots: ["lounas"],
    items: [["broileri", 120], ["salaatti", 80], ["tomaatti", 80], ["kurkku", 80], ["feta", 30], ["oliivioljy", 10], ["ruisleipa", 35]],
  },
  {
    key: "lihapullat-peruna",
    name: "Lihapullat, peruna ja kurkku",
    slots: RUOKA,
    items: [["lihapullat", 150], ["peruna", 250], ["kurkku", 60]],
  },
  {
    key: "soijabolognese",
    name: "Soijabolognese ja täysjyväpasta",
    slots: RUOKA,
    items: [["soijarouhe", 40], ["tajyvapasta", 200], ["tomaattimurska", 150], ["sipuli", 30], ["juusto-17", 15]],
  },
  {
    key: "pihvi-peruna",
    name: "Naudan pihvi, uuniperunat ja salaatti",
    slots: ["paivallinen"],
    items: [["nautapihvi", 150], ["peruna", 250], ["salaatti", 60], ["paprika", 60], ["oliivioljy", 7]],
  },
  {
    key: "katkarapupasta",
    name: "Katkarapu-kesäkurpitsapasta",
    slots: RUOKA,
    items: [["katkarapu", 150], ["pasta", 200], ["kesakurpitsa", 100], ["ruokakerma", 50]],
  },
  {
    key: "kvinoasalaatti",
    name: "Kvinoa-kikhernesalaatti fetalla",
    slots: ["lounas"],
    items: [["kvinoa", 150], ["kikherne", 100], ["feta", 40], ["kurkku", 60], ["tomaatti", 80], ["oliivioljy", 7]],
  },

  // Välipalat
  {
    key: "rahka-banaani",
    name: "Rahka ja banaani",
    slots: VALI,
    items: [["rahka", 200], ["banaani", 120]],
  },
  {
    key: "raejuusto-hedelma",
    name: "Raejuusto ja appelsiini",
    slots: VALI,
    items: [["raejuusto", 150], ["appelsiini", 150]],
  },
  {
    key: "pirtelo-banaani",
    name: "Proteiinipirtelö ja banaani",
    slots: VALI,
    items: [["proteiinijauhe", 30], ["maito-rasvaton", 300], ["banaani", 120]],
  },
  {
    key: "pahkinat-omena",
    name: "Mantelit ja omena",
    slots: ["valipala"],
    items: [["mantelit", 25], ["omena", 150]],
  },
  {
    key: "kalkkunaleipa",
    name: "Ruisleipä kalkkunalla ja raejuustolla",
    slots: VALI,
    items: [["ruisleipa", 35], ["raejuusto", 60], ["kalkkunaleike", 30], ["kurkku", 30]],
  },
  {
    key: "patukka-omena",
    name: "Proteiinipatukka ja omena",
    slots: ["valipala"],
    items: [["proteiinipatukka", 55], ["omena", 150]],
  },
  {
    key: "proteiinirahka",
    name: "Proteiinirahka ja marjat",
    slots: VALI,
    items: [["proteiinirahka", 175], ["mustikka", 70]],
  },
];

const BY_KEY = new Map(MEALS.map((m) => [m.key, m]));
export const mealByKey = (key: string) => BY_KEY.get(key);
