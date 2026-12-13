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
  /**
   * Satsiruoka: resepti yhdelle vuoalle tai kattilalle kaupan pakkauskoista (ks. `PACKS` tiedostossa
   * `diet/foods.ts`). Ateriasuunnitelma kokkaa sen kerran, ja tähteet riittävät seuraaville aterioille.
   */
  pot?: Pot;
}

export interface Pot {
  /** Mikä satsi on, esim. "vuoka" tai "kattila". */
  label: string;
  /** [elintarvikkeen avain, grammat] koko satsille. */
  items: [string, number][];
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
    pot: { label: "pannullinen", items: [["broileri", 680], ["riisi", 1000], ["wokkivihannes", 1000], ["rypsioljy", 30]] },
  },
  {
    key: "jauhelihapasta",
    name: "Jauhelihakastike ja täysjyväpasta",
    slots: RUOKA,
    items: [["jauheliha", 120], ["tajyvapasta", 200], ["tomaattimurska", 150], ["sipuli", 30], ["juusto-17", 15]],
    pot: { label: "kattila", items: [["jauheliha", 600], ["tajyvapasta", 1000], ["tomaattimurska", 780], ["sipuli", 120], ["juusto-17", 60]] },
  },
  {
    key: "makaroonilaatikko",
    name: "Makaroonilaatikko ja kurkku",
    slots: RUOKA,
    items: [["pasta", 250], ["jauheliha", 75], ["maito-kevyt", 150], ["kananmuna", 30], ["sipuli", 15], ["juusto-17", 12], ["kurkku", 60]],
    pot: {
      label: "vuoka",
      items: [["pasta", 1000], ["jauheliha", 300], ["maito-kevyt", 600], ["kananmuna", 120], ["sipuli", 60], ["juusto-17", 50], ["kurkku", 240]],
    },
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
    pot: { label: "pellillinen", items: [["broileri", 680], ["bataatti", 1000], ["parsakaali", 800], ["oliivioljy", 30]] },
  },
  {
    key: "tofu-kikhernecurry",
    name: "Tofu-kikhernecurry ja riisi",
    slots: RUOKA,
    items: [["tofu", 100], ["kikherne", 150], ["tomaattimurska", 150], ["ruokakerma", 50], ["wokkivihannes", 100], ["riisi", 150]],
    pot: { label: "kattila", items: [["tofu", 500], ["kikherne", 480], ["tomaattimurska", 780], ["ruokakerma", 200], ["wokkivihannes", 500], ["riisi", 1000]] },
  },
  {
    key: "linssikeitto",
    name: "Linssikeitto ja juustoleipä",
    slots: RUOKA,
    items: [["linssit", 200], ["peruna", 100], ["porkkana", 60], ["sipuli", 30], ["tomaattimurska", 100], ["ruisleipa", 35], ["juusto-17", 20]],
    pot: { label: "kattila", items: [["linssit", 1250], ["peruna", 500], ["porkkana", 240], ["sipuli", 120], ["tomaattimurska", 390], ["ruisleipa", 140], ["juusto-17", 80]] },
  },
  {
    key: "tonnikalapasta",
    name: "Tonnikalapasta",
    slots: RUOKA,
    items: [["tonnikala", 130], ["pasta", 200], ["pastakastike", 100], ["herne", 50]],
    pot: { label: "kattila", items: [["tonnikala", 520], ["pasta", 1000], ["pastakastike", 500], ["herne", 250]] },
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
    pot: { label: "pellillinen", items: [["possu", 600], ["peruna", 1000], ["parsakaali", 600], ["ruokakerma", 200]] },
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
    pot: { label: "kattila", items: [["seiti", 800], ["peruna", 1000], ["porkkana", 240], ["sipuli", 120], ["ruokakerma", 200], ["ruisleipa", 140]] },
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
    pot: { label: "satsi", items: [["lihapullat", 800], ["peruna", 1000], ["kurkku", 240]] },
  },
  {
    key: "soijabolognese",
    name: "Soijabolognese ja täysjyväpasta",
    slots: RUOKA,
    items: [["soijarouhe", 40], ["tajyvapasta", 200], ["tomaattimurska", 150], ["sipuli", 30], ["juusto-17", 15]],
    pot: { label: "kattila", items: [["soijarouhe", 200], ["tajyvapasta", 1000], ["tomaattimurska", 780], ["sipuli", 120], ["juusto-17", 60]] },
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
