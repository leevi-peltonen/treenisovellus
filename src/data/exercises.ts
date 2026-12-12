/**
 * Liikepankki. Tämä tiedosto on liikkeiden "lähdekoodi": sovellus synkronoi listan
 * tietokantaan käynnistyessä (ks. src/exerciseStore.ts), jotta treeniohjelmat voivat
 * viitata liikkeisiin id:llä.
 */

export const MUSCLE_GROUPS = ["Jalat", "Rinta", "Selkä", "Olkapäät", "Kädet", "Keskivartalo", "Koko keho"] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export interface ExerciseInfo {
  slug: string;
  name: string;
  muscleGroup: MuscleGroup;
  /** Pääasialliset lihakset vapaana tekstinä. */
  muscles: string;
  /** Välineet pilkuilla erotettuina, esim. "Levytanko, penkki"; lue `equipmentOf`-funktiolla. */
  equipment: string;
  steps: string[];
  tips: string[];
  /** Avain tiedostoon src/anim/animations.ts */
  animation: string;
}

/** Liikkeen välineet listana (esim. ["Levytanko", "penkki"]). */
export function equipmentOf(e: ExerciseInfo): string[] {
  return e.equipment
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export const EXERCISES: ExerciseInfo[] = [
  // --- Jalat
  {
    slug: "kyykky",
    name: "Kyykky",
    muscleGroup: "Jalat",
    muscles: "Etureidet, pakarat, takareidet",
    equipment: "Kehonpaino",
    steps: [
      "Seiso jalat hartioiden levyisessä haara-asennossa, varpaat hieman ulospäin.",
      "Vie lantiota taakse ja alas kuin istuisit tuolille. Nosta kädet eteen tasapainoksi.",
      "Laskeudu, kunnes reidet ovat vähintään vaakatasossa.",
      "Ponnista kantapäillä takaisin ylös.",
    ],
    tips: ["Polvet osoittavat varpaiden suuntaan.", "Selkä pysyy suorana ja rinta ylhäällä.", "Kantapäät pysyvät maassa."],
    animation: "kyykky",
  },
  {
    slug: "takakyykky",
    name: "Takakyykky",
    muscleGroup: "Jalat",
    muscles: "Etureidet, pakarat, keskivartalo",
    equipment: "Levytanko",
    steps: [
      "Aseta tanko yläselän päälle ja ota leveä ote.",
      "Jännitä keskivartalo ja nosta tanko telineestä.",
      "Kyykkää lantio taakse ja alas, kunnes reidet ovat vaakatasossa.",
      "Ponnista ylös koko jalkapohjalla.",
    ],
    tips: ["Vedä lapaluut yhteen, jotta tanko pysyy tukevasti.", "Hengitä sisään ennen laskua ja pidätä alaosassa."],
    animation: "takakyykky",
  },
  {
    slug: "sumokyykky",
    name: "Sumokyykky",
    muscleGroup: "Jalat",
    muscles: "Sisäreidet, pakarat, etureidet",
    equipment: "Kahvakuula",
    steps: [
      "Seiso leveässä haara-asennossa varpaat selvästi ulospäin.",
      "Pidä kahvakuulaa suorilla käsillä jalkojen välissä.",
      "Laskeudu suoraan alas pitäen ylävartalon pystyssä.",
      "Nouse ylös puristamalla pakaroita.",
    ],
    tips: ["Työnnä polvia ulospäin koko liikkeen ajan."],
    animation: "sumokyykky",
  },
  {
    slug: "maastaveto",
    name: "Maastaveto",
    muscleGroup: "Jalat",
    muscles: "Takareidet, pakarat, alaselkä, selkä",
    equipment: "Levytanko",
    steps: [
      "Seiso tangon takana, tanko jalkaterien keskikohdan päällä.",
      "Taivuta lonkista ja polvista ja tartu tankoon hartioiden levyisellä otteella.",
      "Suorista selkä, jännitä keskivartalo ja nosta tanko työntämällä lattiaa jaloilla.",
      "Suorista lonkat ylhäällä ja laske tanko hallitusti takaisin.",
    ],
    tips: ["Tanko kulkee lähellä sääriä ja reisiä.", "Älä pyöristä selkää.", "Ylhäällä ei tarvitse taivuttaa taaksepäin."],
    animation: "maastaveto",
  },
  {
    slug: "romanialainen-maastaveto",
    name: "Romanialainen maastaveto",
    muscleGroup: "Jalat",
    muscles: "Takareidet, pakarat",
    equipment: "Levytanko",
    steps: [
      "Seiso suorana tanko käsissä, polvet hieman koukussa.",
      "Vie lantiota taakse ja laske tankoa reisiä pitkin.",
      "Laskeudu, kunnes tunnet venytyksen takareisissä.",
      "Palaa ylös työntämällä lantio eteen.",
    ],
    tips: ["Polvien kulma pysyy lähes samana koko liikkeen.", "Selkä pysyy neutraalina."],
    animation: "romanialainen",
  },
  {
    slug: "askelkyykky",
    name: "Askelkyykky (paikallaan)",
    muscleGroup: "Jalat",
    muscles: "Etureidet, pakarat",
    equipment: "Käsipainot",
    steps: [
      "Ota pitkä askel eteen, käsipainot sivuilla.",
      "Laske takapolvea kohti lattiaa, kunnes etureisi on vaakatasossa.",
      "Ponnista etujalan kantapäällä takaisin ylös.",
      "Tee kaikki toistot ja vaihda jalkaa.",
    ],
    tips: ["Ylävartalo pysyy pystyssä.", "Etupolvi ei kaadu sisäänpäin."],
    animation: "askelkyykky",
  },
  {
    slug: "pakaranosto",
    name: "Pakaranosto",
    muscleGroup: "Jalat",
    muscles: "Pakarat, takareidet",
    equipment: "Kehonpaino",
    steps: [
      "Makaa selällään polvet koukussa ja jalkapohjat lattiassa.",
      "Paina kantapäillä lattiaan ja nosta lantio ylös.",
      "Purista pakaroita yläasennossa hetki.",
      "Laske lantio hallitusti alas.",
    ],
    tips: ["Yläasennossa vartalo on suorassa linjassa polvista hartioihin.", "Älä yliojenna alaselkää."],
    animation: "pakaranosto",
  },
  {
    slug: "pohjenousu",
    name: "Pohjenousu",
    muscleGroup: "Jalat",
    muscles: "Pohkeet",
    equipment: "Käsipainot",
    steps: [
      "Seiso suorana käsipainot sivuilla.",
      "Nouse päkiöille niin korkealle kuin pääset.",
      "Pidä yläasento hetken.",
      "Laske kantapäät hitaasti alas.",
    ],
    tips: ["Tee liike hitaasti, ilman heijausta.", "Korokkeen avulla saat pidemmän liikeradan."],
    animation: "pohjenousu",
  },

  // --- Rinta
  {
    slug: "penkkipunnerrus",
    name: "Penkkipunnerrus",
    muscleGroup: "Rinta",
    muscles: "Rintalihakset, ojentajat, etuolkapäät",
    equipment: "Levytanko, penkki",
    steps: [
      "Makaa penkillä silmät tangon kohdalla, jalat tukevasti lattiassa.",
      "Ota tangosta hieman hartioita leveämpi ote ja nosta se telineestä.",
      "Laske tanko hallitusti rinnan alaosaan.",
      "Punnerra tanko suoraan ylös.",
    ],
    tips: ["Lapaluut yhteen ja alas koko sarjan ajan.", "Kyynärpäät noin 45° kulmassa vartaloon nähden."],
    animation: "penkkipunnerrus",
  },
  {
    slug: "kasipainopenkki",
    name: "Käsipainopenkkipunnerrus",
    muscleGroup: "Rinta",
    muscles: "Rintalihakset, ojentajat, etuolkapäät",
    equipment: "Käsipainot, penkki",
    steps: [
      "Makaa penkillä käsipainot rinnan sivuilla.",
      "Punnerra painot ylös ja hieman toisiaan kohti.",
      "Laske painot hallitusti rinnan sivuille.",
    ],
    tips: ["Käsipainoilla liikerata on pidempi kuin tangolla.", "Pidä ranteet suorina."],
    animation: "kasipainopenkki",
  },
  {
    slug: "punnerrus",
    name: "Punnerrus",
    muscleGroup: "Rinta",
    muscles: "Rintalihakset, ojentajat, keskivartalo",
    equipment: "Kehonpaino",
    steps: [
      "Asetu punnerrusasentoon kädet hartioiden alla, vartalo suorana.",
      "Laske rintaa kohti lattiaa koukistamalla kyynärpäitä.",
      "Punnerra takaisin ylös.",
    ],
    tips: ["Vartalo pysyy suorana kuin lankku.", "Helpotus: tee polvet maassa."],
    animation: "punnerrus",
  },
  {
    slug: "dipit",
    name: "Dipit",
    muscleGroup: "Rinta",
    muscles: "Alarinta, ojentajat, etuolkapäät",
    equipment: "Dippitanko",
    steps: [
      "Nouse dippitangolle kädet suorina.",
      "Kallista ylävartaloa hieman eteen ja laske itseäsi koukistamalla kyynärpäitä.",
      "Laskeudu, kunnes olkavarret ovat suunnilleen vaakatasossa.",
      "Punnerra takaisin ylös.",
    ],
    tips: ["Pystympi ylävartalo kuormittaa enemmän ojentajia.", "Älä laskeudu liian syvälle, jos olkapäät aristavat."],
    animation: "dipit",
  },

  // --- Selkä
  {
    slug: "leuanveto",
    name: "Leuanveto (vastaote)",
    muscleGroup: "Selkä",
    muscles: "Leveät selkälihakset, hauikset",
    equipment: "Leuanvetotanko",
    steps: [
      "Roiku tangosta kämmenet itseesi päin, kädet hartioiden levyisellä otteella.",
      "Vedä lapaluut alas ja nosta itseäsi, kunnes leuka on tangon yläpuolella.",
      "Laskeudu hallitusti suorille käsille.",
    ],
    tips: ["Vältä heijaamista.", "Helpotus: kuminauha tai avustettu laite."],
    animation: "leuanveto",
  },
  {
    slug: "kulmasoutu",
    name: "Kulmasoutu",
    muscleGroup: "Selkä",
    muscles: "Selkä, takaolkapäät, hauikset",
    equipment: "Levytanko",
    steps: [
      "Seiso polvet hieman koukussa ja kallista ylävartalo noin 45° eteen.",
      "Anna tangon roikkua suorilla käsillä.",
      "Vedä tanko vatsaa kohti kyynärpäät taakse.",
      "Laske tanko hallitusti alas.",
    ],
    tips: ["Selkä pysyy suorana koko sarjan.", "Purista lapaluut yhteen yläasennossa."],
    animation: "kulmasoutu",
  },
  {
    slug: "takaolkapaa-vipunosto",
    name: "Vipunosto etukumarassa",
    muscleGroup: "Selkä",
    muscles: "Takaolkapäät, lapaluiden lähentäjät",
    equipment: "Käsipainot",
    steps: [
      "Kumarru eteen suoralla selällä, käsipainot roikkuvat hartioiden alla.",
      "Nosta painot sivuille kyynärpäät hieman koukussa.",
      "Laske hallitusti alas.",
    ],
    tips: ["Käytä kevyitä painoja ja hallittua tempoa."],
    animation: "takaolkapaa",
  },
  {
    slug: "superman",
    name: "Superman",
    muscleGroup: "Selkä",
    muscles: "Alaselkä, pakarat",
    equipment: "Kehonpaino",
    steps: [
      "Makaa vatsallaan kädet suorina pään yläpuolella.",
      "Nosta samanaikaisesti kädet, rinta ja jalat irti alustasta.",
      "Pidä yläasento 1–2 sekuntia ja laske alas.",
    ],
    tips: ["Katse pysyy alustassa, niska neutraalina."],
    animation: "superman",
  },

  // --- Olkapäät
  {
    slug: "pystypunnerrus",
    name: "Pystypunnerrus",
    muscleGroup: "Olkapäät",
    muscles: "Olkapäät, ojentajat, yläselkä",
    equipment: "Levytanko",
    steps: [
      "Seiso tanko solisluiden päällä, ote hieman hartioita leveämpi.",
      "Jännitä pakarat ja keskivartalo.",
      "Punnerra tanko suoraan ylös pään yli.",
      "Laske tanko hallitusti takaisin solisluille.",
    ],
    tips: ["Vie päätä hieman taakse, jotta tanko pääsee kulkemaan suoraan.", "Älä notkista alaselkää."],
    animation: "pystypunnerrus",
  },
  {
    slug: "vipunosto-sivulle",
    name: "Vipunosto sivulle",
    muscleGroup: "Olkapäät",
    muscles: "Keskiolkapäät",
    equipment: "Käsipainot",
    steps: [
      "Seiso käsipainot sivuilla, kyynärpäät hieman koukussa.",
      "Nosta painot sivuille hartioiden korkeudelle.",
      "Laske hitaasti alas.",
    ],
    tips: ["Johda liikettä kyynärpäillä.", "Kevyt paino ja puhdas tekniikka toimivat parhaiten."],
    animation: "vipunostoSivu",
  },
  {
    slug: "vipunosto-eteen",
    name: "Vipunosto eteen",
    muscleGroup: "Olkapäät",
    muscles: "Etuolkapäät",
    equipment: "Käsipainot",
    steps: [
      "Seiso käsipainot reisien edessä.",
      "Nosta painot suorin käsin eteen hartioiden korkeudelle.",
      "Laske hallitusti alas.",
    ],
    tips: ["Älä heijaa ylävartalolla."],
    animation: "vipunostoEteen",
  },

  // --- Kädet
  {
    slug: "hauiskaanto",
    name: "Hauiskääntö",
    muscleGroup: "Kädet",
    muscles: "Hauikset",
    equipment: "Käsipainot",
    steps: [
      "Seiso käsipainot sivuilla, kämmenet eteenpäin.",
      "Koukista kyynärpäät ja nosta painot hartioita kohti.",
      "Laske hitaasti suorille käsille.",
    ],
    tips: ["Kyynärpäät pysyvät kyljissä.", "Älä heijaa vartalolla."],
    animation: "hauiskaanto",
  },
  {
    slug: "vasarakaanto",
    name: "Vasarakääntö",
    muscleGroup: "Kädet",
    muscles: "Hauikset, olkavarsilihas, kyynärvarret",
    equipment: "Käsipainot",
    steps: [
      "Seiso käsipainot sivuilla, kämmenet toisiaan kohti.",
      "Koukista kyynärpäät pitäen kämmenet samassa asennossa.",
      "Laske hallitusti alas.",
    ],
    tips: ["Ote pysyy neutraalina koko liikkeen ajan."],
    animation: "vasarakaanto",
  },
  {
    slug: "ojentajapunnerrus-paan-yli",
    name: "Ojentajapunnerrus pään yli",
    muscleGroup: "Kädet",
    muscles: "Ojentajat",
    equipment: "Käsipainot",
    steps: [
      "Nosta käsipainot suorille käsille pään yläpuolelle.",
      "Laske painot pään taakse koukistamalla vain kyynärpäitä.",
      "Ojenna kädet takaisin suoriksi.",
    ],
    tips: ["Olkavarret pysyvät paikallaan lähellä päätä.", "Jännitä keskivartalo, ettei alaselkä notkistu."],
    animation: "ojentajaPaanYli",
  },

  // --- Keskivartalo
  {
    slug: "lankku",
    name: "Lankku",
    muscleGroup: "Keskivartalo",
    muscles: "Vatsalihakset, syvät vatsalihakset, olkapäät",
    equipment: "Kehonpaino",
    steps: [
      "Asetu kyynärvarsien ja varpaiden varaan.",
      "Jännitä vatsa ja pakarat niin, että vartalo on suora linja.",
      "Pidä asento tavoiteajan ja hengitä rauhallisesti.",
    ],
    tips: ["Lantio ei saa painua alas eikä nousta pystyyn.", "Aloita 20–30 sekunnin pidoilla."],
    animation: "lankku",
  },
  {
    slug: "vatsarutistus",
    name: "Vatsarutistus",
    muscleGroup: "Keskivartalo",
    muscles: "Suorat vatsalihakset",
    equipment: "Kehonpaino",
    steps: [
      "Makaa selällään polvet koukussa.",
      "Rullaa lapaluut irti alustasta vatsalihaksilla.",
      "Laske hallitusti alas.",
    ],
    tips: ["Liike on lyhyt: alaselkä pysyy alustassa.", "Älä vedä niskasta."],
    animation: "vatsarutistus",
  },
  {
    slug: "jalkojen-nosto",
    name: "Jalkojen nosto maaten",
    muscleGroup: "Keskivartalo",
    muscles: "Alavatsa, lonkankoukistajat",
    equipment: "Kehonpaino",
    steps: [
      "Makaa selällään kädet vartalon vieressä.",
      "Nosta suorat jalat pystyyn.",
      "Laske jalat hitaasti alas koskematta lattiaan.",
    ],
    tips: ["Paina alaselkää alustaan.", "Helpotus: pidä polvet koukussa."],
    animation: "jalkojenNosto",
  },
  {
    slug: "venalainen-kierto",
    name: "Venäläinen kierto",
    muscleGroup: "Keskivartalo",
    muscles: "Vinot vatsalihakset",
    equipment: "Kehonpaino",
    steps: [
      "Istu polvet koukussa ja kallista ylävartaloa taakse.",
      "Kierrä ylävartaloa puolelta toiselle kädet edessä.",
    ],
    tips: ["Selkä pysyy suorana.", "Vaikeutus: nosta jalat irti lattiasta tai pidä painoa käsissä."],
    animation: "venalainenKierto",
  },
  {
    slug: "vuorikiipeilija",
    name: "Vuorikiipeilijä",
    muscleGroup: "Keskivartalo",
    muscles: "Vatsalihakset, lonkankoukistajat, olkapäät",
    equipment: "Kehonpaino",
    steps: [
      "Asetu punnerrusasentoon.",
      "Tuo vuorotellen polvea kohti rintaa nopeassa tahdissa.",
    ],
    tips: ["Lantio pysyy alhaalla.", "Kädet pysyvät hartioiden alla."],
    animation: "vuorikiipeilija",
  },

  // --- Koko keho
  {
    slug: "haarahyppy",
    name: "Haarahyppy",
    muscleGroup: "Koko keho",
    muscles: "Pohkeet, olkapäät, sydän ja verenkierto",
    equipment: "Kehonpaino",
    steps: [
      "Seiso jalat yhdessä kädet sivuilla.",
      "Hyppää jalat haaralleen ja vie kädet pään yläpuolelle.",
      "Hyppää takaisin alkuasentoon.",
    ],
    tips: ["Laskeudu päkiöille pehmeästi."],
    animation: "haarahyppy",
  },
  {
    slug: "burpee",
    name: "Burpee",
    muscleGroup: "Koko keho",
    muscles: "Koko keho",
    equipment: "Kehonpaino",
    steps: [
      "Kyykisty ja aseta kädet lattiaan.",
      "Hyppää jalat taakse punnerrusasentoon.",
      "Hyppää jalat takaisin käsien viereen.",
      "Ponnista ylös hyppyyn kädet ylhäällä.",
    ],
    tips: ["Helpotus: astu jalat taakse hyppäämisen sijaan."],
    animation: "burpee",
  },
  {
    slug: "kahvakuulaheilautus",
    name: "Kahvakuulaheilautus",
    muscleGroup: "Koko keho",
    muscles: "Pakarat, takareidet, selkä",
    equipment: "Kahvakuula",
    steps: [
      "Seiso hartioita leveämmässä haara-asennossa, kahvakuula molemmissa käsissä.",
      "Heilauta kuula jalkojen väliin viemällä lantiota taakse.",
      "Ojenna lonkat räjähtävästi, jolloin kuula nousee rinnan korkeudelle.",
      "Anna kuulan pudota takaisin ja jatka seuraavaan toistoon.",
    ],
    tips: ["Voima tulee lantiosta, ei käsistä.", "Selkä pysyy suorana alaosassa."],
    animation: "kahvakuula",
  },
  // --- Kotitreeni: kuminauha ja käsipainot (#44)
  {
    slug: "goblet-kyykky",
    name: "Goblet-kyykky",
    muscleGroup: "Jalat",
    muscles: "Etureidet, pakarat, keskivartalo",
    equipment: "Käsipainot",
    steps: [
      "Pidä yhtä käsipainoa pystyssä rinnan edessä molemmin käsin.",
      "Seiso jalat hartioita leveämmällä, varpaat hieman ulospäin.",
      "Kyykkää lantio alas polvien väliin, kunnes reidet ovat vaakatasossa.",
      "Ponnista ylös koko jalkapohjalla.",
    ],
    tips: ["Kyynärpäät osoittavat alas ja paino pysyy lähellä rintaa.", "Selkä pysyy pystympänä kuin tavallisessa kyykyssä."],
    animation: "goblet-kyykky",
  },
  {
    slug: "bulgarialainen-askelkyykky",
    name: "Bulgarialainen askelkyykky",
    muscleGroup: "Jalat",
    muscles: "Etureidet, pakarat",
    equipment: "Käsipainot",
    steps: [
      "Seiso selkä tuolia, sohvaa tai penkkiä kohti ja nosta takajalan jalkapöytä sen päälle.",
      "Ota käsipainot käsiin ja astu etujalalla niin pitkälle, että polvi pysyy kyykyssä nilkan päällä.",
      "Laske suoraan alas, kunnes takapolvi on lähellä lattiaa.",
      "Ponnista etujalan kantapäällä ylös. Tee kaikki toistot ja vaihda jalkaa.",
    ],
    tips: ["Paino on etujalalla; takajalka vain tasapainottaa.", "Aloita ilman painoja, jos tasapaino horjuu."],
    animation: "bulgarialainen-askelkyykky",
  },
  {
    slug: "kasipainomaastaveto",
    name: "Käsipainomaastaveto",
    muscleGroup: "Selkä",
    muscles: "Pakarat, takareidet, alaselkä",
    equipment: "Käsipainot",
    steps: [
      "Seiso lantion levyisessä haara-asennossa käsipainot reisien edessä.",
      "Työnnä lantio taakse ja laske painot säären puoliväliin selkä suorana, polvet hieman koukussa.",
      "Nouse ylös työntämällä lantio eteen ja purista pakarat yhteen.",
    ],
    tips: ["Painot kulkevat lähellä jalkoja.", "Katse pysyy lattiassa hieman edessä, niska neutraalina."],
    animation: "kasipainomaastaveto",
  },
  {
    slug: "lattiapunnerrus",
    name: "Lattiapunnerrus käsipainoilla",
    muscleGroup: "Rinta",
    muscles: "Rintalihakset, ojentajat, etuolkapäät",
    equipment: "Käsipainot",
    steps: [
      "Makaa selälläsi lattialla polvet koukussa, käsipainot suorilla käsillä rinnan yläpuolella.",
      "Laske painot hallitusti, kunnes olkavarret koskettavat lattiaa.",
      "Pysähdy hetkeksi ja punnerra takaisin ylös.",
    ],
    tips: ["Kyynärpäät noin 45 asteen kulmassa vartaloon nähden.", "Lattia rajaa liikeradan, joten liike on olkapäille ystävällinen ilman penkkiä."],
    animation: "lattiapunnerrus",
  },
  {
    slug: "kasipainopystypunnerrus",
    name: "Pystypunnerrus käsipainoilla",
    muscleGroup: "Olkapäät",
    muscles: "Olkapäät, ojentajat",
    equipment: "Käsipainot",
    steps: [
      "Seiso tai istu ryhdikkäästi, käsipainot hartioiden korkeudella kämmenet eteenpäin.",
      "Punnerra painot suoraan ylös pään yläpuolelle.",
      "Laske hallitusti takaisin hartioiden korkeudelle.",
    ],
    tips: ["Jännitä vatsa, ettei alaselkä notkistu.", "Älä lukitse kyynärpäitä täysin yläasennossa."],
    animation: "kasipainopystypunnerrus",
  },
  {
    slug: "yhden-kaden-soutu",
    name: "Yhden käden soutu",
    muscleGroup: "Selkä",
    muscles: "Leveä selkälihas, yläselkä, hauikset",
    equipment: "Käsipainot",
    steps: [
      "Nojaa vapaalla kädellä tuoliin tai polveen, selkä suorana lähes vaakatasossa.",
      "Pidä käsipainoa suoralla kädellä olkapään alla.",
      "Vedä paino lantiota kohti kyynärpää vartalon vieressä.",
      "Laske hallitusti alas. Tee toistot ja vaihda kättä.",
    ],
    tips: ["Liike lähtee lapaluusta, ei kyynärvarresta.", "Älä kierrä ylävartaloa painon mukana."],
    animation: "yhden-kaden-soutu",
  },
  {
    slug: "nauhasoutu",
    name: "Soutu kuminauhalla",
    muscleGroup: "Selkä",
    muscles: "Yläselkä, leveä selkälihas, hauikset",
    equipment: "Kuminauha",
    steps: [
      "Kiinnitä nauha ovenkarmiin tai tukevaan kohtaan rinnan korkeudelle.",
      "Ota kahvoista kiinni ja peruuta, kunnes nauha kiristyy suorilla käsillä.",
      "Vedä kahvat kylkiin ja purista lapaluut yhteen.",
      "Palauta hallitusti suorille käsille.",
    ],
    tips: ["Olkapäät pysyvät alhaalla korvista.", "Vaikeuta astumalla kauemmas kiinnityspisteestä."],
    animation: "nauhasoutu",
  },
  {
    slug: "face-pull",
    name: "Face pull kuminauhalla",
    muscleGroup: "Olkapäät",
    muscles: "Takaolkapäät, kiertäjäkalvosin, yläselkä",
    equipment: "Kuminauha",
    steps: [
      "Kiinnitä nauha kasvojen korkeudelle tai hieman ylemmäs.",
      "Ota kahvoista kiinni peukalot taaksepäin ja peruuta, kunnes nauha kiristyy.",
      "Vedä kahvat kasvoja kohti kyynärpäät korkealla ja käännä kädet lopussa ulos.",
      "Palauta hallitusti.",
    ],
    tips: ["Kevyt vastus ja hidas tempo toimivat parhaiten.", "Hyvä vastaliike istumatyölle ja punnerruksille."],
    animation: "face-pull",
  },
  {
    slug: "rintapunnerrus-nauhalla",
    name: "Rintapunnerrus kuminauhalla",
    muscleGroup: "Rinta",
    muscles: "Rintalihakset, ojentajat, etuolkapäät",
    equipment: "Kuminauha",
    steps: [
      "Kiinnitä nauha selän taakse rinnan korkeudelle ja seiso nauhasta poispäin porrasasennossa.",
      "Pidä kahvoja rinnan sivuilla kyynärpäät koukussa.",
      "Punnerra kädet suoriksi eteen ja tuo kahvat lähelle toisiaan.",
      "Palauta hallitusti rinnan sivuille.",
    ],
    tips: ["Keskivartalo pysyy jäntevänä, ettei nauha vedä taaksepäin.", "Vaihda etujalkaa sarjojen välillä."],
    animation: "rintapunnerrus-nauhalla",
  },
  {
    slug: "pallof-punnerrus",
    name: "Pallof-punnerrus",
    muscleGroup: "Keskivartalo",
    muscles: "Vatsalihakset, vinot vatsalihakset",
    equipment: "Kuminauha",
    steps: [
      "Kiinnitä nauha sivullesi rinnan korkeudelle ja seiso kylki kiinnityspistettä kohti.",
      "Pidä kahvaa molemmin käsin rinnan edessä.",
      "Punnerra kädet suoriksi eteen ja vastusta nauhan kiertoa.",
      "Pidä 2 sekuntia ja palauta rintaan. Tee toistot molemmille puolille.",
    ],
    tips: ["Lantio ja hartiat osoittavat suoraan eteen koko ajan.", "Vaikeuta astumalla kauemmas."],
    animation: "pallof-punnerrus",
  },
  {
    slug: "nauhahauiskaanto",
    name: "Hauiskääntö kuminauhalla",
    muscleGroup: "Kädet",
    muscles: "Hauikset",
    equipment: "Kuminauha",
    steps: [
      "Seiso nauhan keskikohdan päällä, kahvat käsissä kämmenet eteenpäin.",
      "Koukista kyynärpäät ja nosta kahvat hartioita kohti.",
      "Laske hallitusti alas.",
    ],
    tips: ["Kyynärpäät pysyvät kylkien vieressä.", "Leveämpi seisonta kiristää nauhaa."],
    animation: "nauhahauiskaanto",
  },
  {
    slug: "nauhaojentaja",
    name: "Ojentajapunnerrus kuminauhalla",
    muscleGroup: "Kädet",
    muscles: "Ojentajat",
    equipment: "Kuminauha",
    steps: [
      "Kiinnitä nauha korkealle, esim. oven yläreunaan.",
      "Ota kahvoista kiinni kyynärpäät kylkien vieressä ja koukussa.",
      "Ojenna kädet suoriksi alas.",
      "Palauta hallitusti, kyynärpäät pysyvät paikallaan.",
    ],
    tips: ["Nojaa hieman eteen.", "Liike tapahtuu vain kyynärnivelessä."],
    animation: "nauhaojentaja",
  },
];
