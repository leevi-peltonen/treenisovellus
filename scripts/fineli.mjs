// Muuntaa Finelin (THL) avoimen datan sovelluksen elintarvikepankiksi (#55).
//
// Käyttö:
//   1. Lataa "Fineli – peruspaketti" (CSV, zip) osoitteesta https://fineli.fi/fineli/fi/avoin-data
//   2. Pura zip kansioon, esim. C:\Temp\Fineli_Rel20
//   3. node scripts/fineli.mjs C:\Temp\Fineli_Rel20
//
// Tulos kirjoitetaan tiedostoon src/data/fineli.json. Aineiston lisenssi on CC BY 4.0,
// ja lähde mainitaan sovelluksen Ruoat-näkymässä.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2];
if (!dir || !existsSync(join(dir, "food.csv"))) {
  console.error("Anna purettu Fineli-kansio, jossa on food.csv: node scripts/fineli.mjs <kansio>");
  process.exit(1);
}

/** Finelin tiedostot ovat osin UTF-8-, osin ISO-8859-1-koodattuja; kokeillaan ensin UTF-8:aa. */
function readText(name) {
  const bytes = readFileSync(join(dir, name));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("latin1").decode(bytes);
  }
}

/** Puolipiste-eroteltu CSV otsikkorivillä. */
function readCsv(name) {
  const text = readText(name);
  const [head, ...lines] = text.split(/\r?\n/).filter((l) => l.trim());
  const cols = head.split(";");
  return lines.map((l) => {
    const v = l.split(";");
    return Object.fromEntries(cols.map((c, i) => [c, v[i] ?? ""]));
  });
}

const num = (s) => (s === "" || s === undefined ? 0 : Number(String(s).replace(",", ".")));
const round1 = (n) => Math.round(n * 10) / 10;

const foods = readCsv("food.csv");
const names = new Map(readCsv("foodname_FI.csv").map((r) => [r.FOODID, r.FOODNAME]));
const values = new Map();
for (const r of readCsv("component_value.csv")) {
  if (!["ENERC", "PROT", "CHOAVL", "FAT"].includes(r.EUFDNAME)) continue;
  if (!values.has(r.FOODID)) values.set(r.FOODID, {});
  values.get(r.FOODID)[r.EUFDNAME] = num(r.BESTLOC);
}
const parts = new Map();
if (existsSync(join(dir, "contribfood.csv"))) {
  for (const r of readCsv("contribfood.csv")) {
    if (!parts.has(r.FOODID)) parts.set(r.FOODID, []);
    parts.get(r.FOODID).push(r.CONFDID);
  }
}
const byId = new Map(foods.map((f) => [f.FOODID, f]));
// Ruokamitat: keskikokoinen kappale tai keskikokoinen annos grammoina.
const units = new Map();
if (existsSync(join(dir, "foodaddunit.csv"))) {
  for (const r of readCsv("foodaddunit.csv")) {
    if (!units.has(r.FOODID)) units.set(r.FOODID, {});
    units.get(r.FOODID)[r.FOODUNIT] = num(r.MASS);
  }
}

// Lastenruoat, äidinmaitokorvikkeet ja kliiniset ravintovalmisteet eivät kuulu treenaajan ruokapankkiin.
const SKIP_USE_CLASSES = new Set(["BABYFTOT", "MMILK", "SPECTOT"]);

/** Sovelluksen ryhmä Finelin käyttöluokasta (FUCLASS) ja raaka-aineluokasta (IGCLASS). */
function category(f) {
  // Palkokasvit ja pähkinät omiin ryhmiinsä, ellei kyse ole esim. soijajäätelöstä tai leivästä.
  if (["VEGDITOT", "MISCTOT", "FATTOT"].includes(f.FUCLASSP)) {
    if (["PEABEAN", "SOYAPROD"].includes(f.IGCLASS)) return "kasviproteiini";
    if (f.IGCLASS === "NUTSEED") return "rasvat";
  }
  switch (f.FUCLASSP) {
    case "CEBAKTOT":
      return ["BUN", "BAKSWEET", "BISCUIT", "BAKSALT", "SANDWICH", "PIZZA", "CERPR"].includes(f.FUCLASS) ? "valmisruoat" : "viljat";
    case "POTATOT":
      return f.FUCLASS === "POTACOOK" ? "viljat" : "valmisruoat";
    case "MILKDTOT":
    case "EGGDISH":
      return "maito";
    case "MEATDTOT":
    case "FISHDTOT":
      return "liha";
    case "VEGDITOT":
      return ["VEGDISH", "VEGCASS", "VEGSOUP"].includes(f.FUCLASS) ? "valmisruoat" : "kasvikset";
    case "SALADTOT":
      return "kasvikset";
    case "FRUDITOT":
      return "hedelmat";
    case "FATTOT":
      return "rasvat";
    default:
      return "muut";
  }
}

// Finelin oma erityisruokavalioluokitus: lakto-ovo-vegetaarinen vastaa sovelluksen kasvisruokavaliota.
const VEG_DIETS = new Set(["LACOVEGE", "LACVEGE", "VEGAN"]);
const vegByDiet = existsSync(join(dir, "specdiet.csv"))
  ? new Set(readCsv("specdiet.csv").filter((r) => VEG_DIETS.has(r.SPECDIET)).map((r) => r.FOODID))
  : null;

const MEAT_FISH_INGREDIENT = new Set(["MEATTOT", "FISHTOT"]);
const MEAT_FISH_USE = new Set(["MEATDTOT", "FISHDTOT"]);
const vegCache = new Map();
/**
 * Kasvisruokaan sopiva. Uusissa julkaisuissa (specdiet.csv) käytetään Finelin luokitusta,
 * vanhoissa päätellään: ei lihaa eikä kalaa itsessään eikä reseptin raaka-aineissa.
 */
function isVeg(id, seen = new Set()) {
  if (vegByDiet) return vegByDiet.has(id);
  if (vegCache.has(id)) return vegCache.get(id);
  const f = byId.get(id);
  if (!f || seen.has(id)) return true;
  seen.add(id);
  const veg = !MEAT_FISH_INGREDIENT.has(f.IGCLASSP) && !MEAT_FISH_USE.has(f.FUCLASSP) && (parts.get(id) ?? []).every((p) => isVeg(p, seen));
  vegCache.set(id, veg);
  return veg;
}

/** Fineli kirjoittaa nimet isoilla kirjaimilla: "KAURAPUURO, VESI" -> "Kaurapuuro, vesi". */
function prettyName(name) {
  const n = name.trim();
  if (n !== n.toUpperCase()) return n;
  const lower = n.toLocaleLowerCase("fi-FI");
  return lower.charAt(0).toLocaleUpperCase("fi-FI") + lower.slice(1);
}

/** [grammat, 1 = kappaletavara] tai tyhjä, jos ruokamittaa ei ole. */
function portion(id) {
  const u = units.get(id) ?? {};
  if (u.KPL_M) return [round1(u.KPL_M), 1];
  if (u.PORTM) return [round1(u.PORTM), 0];
  return [];
}

const CATEGORIES = ["viljat", "maito", "liha", "kasviproteiini", "hedelmat", "kasvikset", "rasvat", "valmisruoat", "muut"];
const rows = [];
for (const f of foods) {
  if (SKIP_USE_CLASSES.has(f.FUCLASSP)) continue;
  const name = names.get(f.FOODID) ?? f.FOODNAME;
  // "(ARC)" = arkistoitu, markkinoilta poistunut tuote.
  if (name.startsWith("(ARC)")) continue;
  const v = values.get(f.FOODID);
  if (!v || v.ENERC === undefined) continue;
  rows.push([
    Number(f.FOODID),
    prettyName(name),
    Math.round(v.ENERC / 4.184),
    round1(v.PROT ?? 0),
    round1(v.CHOAVL ?? 0),
    round1(v.FAT ?? 0),
    CATEGORIES.indexOf(category(f)),
    isVeg(f.FOODID) ? 1 : 0,
    ...portion(f.FOODID),
  ]);
}
rows.sort((a, b) => a[1].localeCompare(b[1], "fi"));

// descript.txt kertoo julkaisun numeron, esim. "Versio. Version. Release. 20.0".
const descript = existsSync(join(dir, "descript.txt")) ? readText("descript.txt") : "";
const releaseNo = /Release\.\s*([\d.]+)/.exec(descript)?.[1];
const release = releaseNo ? `julkaisu ${releaseNo}` : basename(resolve(dir));
const out = {
  source: `Fineli, Terveyden ja hyvinvoinnin laitos (THL), ${release}`,
  license: "CC BY 4.0",
  categories: CATEGORIES,
  // Per 100 g: [id, nimi, kcal, proteiini, hiilihydraatit (ilman kuitua), rasva, ryhmän indeksi,
  // kasvis 1/0, (annoksen grammat, kappaletavara 1/0)]
  foods: rows,
};
const target = fileURLToPath(new URL("../src/data/fineli.json", import.meta.url));
writeFileSync(target, JSON.stringify(out).replace(/\],\[/g, "],\n["));
console.log(`${rows.length} elintarviketta (${release}) -> ${target}`);
