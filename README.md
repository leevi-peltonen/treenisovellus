# Treenisovellus

Windows-työpöytäsovellus treenaamiseen: liikepankki 3D-animoiduilla liikeohjeilla, oman treeniohjelman luonti ja kirjaus sekä ruokavaliot.

Tekniikka: [Tauri 2](https://tauri.app) + React + TypeScript (Vite), data paikallisessa SQLite-tietokannassa (`tauri-plugin-sql`).

## Vaatimukset (Windows)

1. [Node.js](https://nodejs.org) 20 tai uudempi
2. [Rust](https://rustup.rs) (stable, MSVC-toolchain)
3. Microsoft C++ Build Tools ("Desktop development with C++")
4. WebView2 (valmiina Windows 10/11:ssä)

Tarkemmin: https://tauri.app/start/prerequisites/

## Käynnistys

```powershell
npm install
npm run tauri dev
```

Ensimmäinen käynnistys kääntää Rust-osan ja kestää muutaman minuutin.

Käyttöliittymää voi kokeilla myös pelkässä selaimessa: `npm run dev` ja avaa `http://localhost:1420`.
Silloin data tallentuu selaimen muistiin (sql.js), ei sovelluksen tietokantaan.

Yksikkötestit (ohjelmageneraattori, kalenteri, progressio, tilastot, kalorilaskuri, ateriasuunnitelma, painotrendi, venytykset ja venyttelyrutiinit): `npm test`.

Päästä päähän -testit (`e2e/`, Playwright) käyvät selaimessa läpi tärkeimmät polut: ohjelman luonti,
treenin kirjaus ja historia, ruokavalion käyttöönotto ja aterian kirjaus sekä ohjattu venyttely.
Ensimmäisellä kerralla asenna selain komennolla `npx playwright install chromium`, sen jälkeen
`npm run e2e`. Testit käynnistävät `npm run dev` -palvelimen itse ja alkavat aina tyhjästä
selaintietokannasta, joten ne eivät koske sovelluksen omaan tietokantaan. CI ajaa ne jokaisessa
PR:ssä; jos testi kaatuu, kuvakaappaukset löytyvät ajon artefakteista (`e2e-tulokset`).

Asennettava versio (`.msi` / `.exe`) tehdään komennolla `npm run tauri build`; tulos löytyy kansiosta `src-tauri/target/release/bundle/`.

## Julkaisu ja päivitykset

Versionumero on vain `package.json`-tiedostossa (Tauri lukee sen sieltä). Uusi versio julkaistaan näin:

```powershell
git checkout main
git pull
npm version 0.2.0        # päivittää package.jsonin, tekee commitin ja tagin v0.2.0
git push --follow-tags
```

Tagin push käynnistää GitHub Actions -työnkulun `Julkaisu` (`.github/workflows/release.yml`), joka kääntää
Windows-asennuspaketit, allekirjoittaa päivitystiedostot ja liittää ne GitHub Releaseen. Asennettu sovellus
tarkistaa käynnistyessään, onko uudempi versio julkaistu, ja tarjoaa päivitystä. Ennen asennusta sovellus
ottaa tietokannasta varmuuskopion.

Päivitykset allekirjoitetaan avaimella, jonka yksityinen osa on repon salaisuutena
`TAURI_SIGNING_PRIVATE_KEY` (Settings → Secrets and variables → Actions) ja julkinen osa
`src-tauri/tauri.conf.json`-tiedostossa. Avain tehdään kerran komennolla
`npx tauri signer generate -w "$env:USERPROFILE\.tauri\treenisovellus.key"`. Säilytä avaintiedosto: jos se
katoaa, jo asennetut versiot eivät hyväksy uusia päivityksiä, ja sovellus pitää asentaa kerran käsin.

Työnkulun voi ajaa myös käsin (Actions → Julkaisu → Run workflow): silloin asennuspaketit tulevat
ladattavaksi työnkulun artefakteina, eikä julkaisua tehdä.

## Rakenne

| Polku | Sisältö |
| --- | --- |
| `src/App.tsx` | Pääikkuna ja välilehdet |
| `src/views/` | Tänään (etusivu), Treeni, Ruokavalio, Liikkeet ja Asetukset (⚙ yläpalkin oikeassa reunassa) |
| `src/views/HomeView.tsx`, `src/views/home/` | Tänään-etusivu: treenin aloitus, ilmoitukset, venyttely, kuntopiiri, ruoka ("Söin tämän"), punnitus ja viikko |
| `src/views/settings/`, `src/components/InventoryEditor.tsx` | Asetukset ryhmittäin: minä ja tavoite, välineet, treeni, ruokavalio, venyttely ja tauot, ääni ja ilmoitukset, tiedot |
| `src/nav.ts` | Siirtyminen välilehdelle ja asetusryhmään mistä tahansa näkymästä |
| `src/zoom.ts`, `src/useMediaQuery.ts` | Näkymän koko (Asetukset → Näkymä) ja leveän näytön sarakkeet |
| `src/backup.ts`, `src-tauri/src/backup.rs` | Tietokannan varmuuskopiot ja palautus |
| `src/exporter.ts`, `src-tauri/src/export.rs` | Tietojen vienti CSV- ja JSON-tiedostoiksi (Asetukset → Tiedot ja varmuuskopiot) |
| `src/views/training/` | Ohjattu aloitus, ohjelma, kalenteri, treenin kirjaus ja Seuranta (historia, edistyminen, paino) |
| `src/training/` | Treenilogiikka: ohjelmageneraattori, kalenteri, progressio, tilastot ja tietokantafunktiot |
| `src/circuit/`, `src/views/circuit/` | Kuntopiiri: piirigeneraattori, ohjatun piirin aikajana, ehdotus lepopäivälle ja ohjattu tila |
| `src/views/diet/` | Ruokavalion ohjattu aloitus, Päivä (päiväkirja), Viikko ja ostoslista, Ruoat; painon kehitys näkyy Treeni → Seuranta |
| `src/views/stretching/` | Venytykset Liikkeet-välilehdellä, ohjattu venyttely, Treeni → Venyttely, liikkuvuustesti, taukomuistutus |
| `src/stretching/` | Venyttelylogiikka: rutiinigeneraattori, ohjatun venyttelyn aikajana, tilastot, liikkuvuustestit, taukomuistutus ja tietokantafunktiot |
| `src/diet/` | Ruokavaliologiikka: kalori- ja makrolaskuri, elintarvikkeet, ateriapankki, ateriasuunnittelija, painotrendi ja tietokantafunktiot |
| `scripts/fineli.mjs` | Finelin avoimen datan muunnos tiedostoksi `src/data/fineli.json` |
| `src/db.ts` | Tietokantayhteys frontendista |
| `src/devDb.ts` | Selaimen testitietokanta (sql.js), kun sovellusta ajetaan ilman Tauria |
| `src/data/exercises.ts` | Liikepankki: nimet, lihasryhmät, ohjeet |
| `src/data/stretches.ts` | Venytyspankki: kohdealueet, pidot, paikka, ohjeet ja varoitukset |
| `src/anim/` | 3D-hahmo, animaatiomoottori, liikkeiden ja venytysten animaatiot (three.js) |
| `src/components/ExerciseViewer.tsx` | 3D-katselin |
| `e2e/`, `playwright.config.ts` | Päästä päähän -testit selaimessa (`npm run e2e`) |
| `dev/preview.html` | Animaatioiden kehitysnäkymä (`npm run dev` → `/dev/preview.html`) |
| `dev/gallery.html`, `src/anim/audit.ts` | Animaatiogalleria ja animaatioiden automaattitarkistus |
| `src-tauri/src/lib.rs` | Tauri-sovellus ja migraatioiden rekisteröinti |
| `src-tauri/migrations/` | SQLite-skeema |
| `src/components/UpdateBanner.tsx` | Päivitysilmoitus: uuden version tarkistus, varmuuskopio ja asennus |
| `mobile/`, `vite.mobile.config.ts` | Puhelinsovellus: ostoslista iPhonelle (PWA, `npm run dev:mobile`, `npm run build:mobile`) |
| `src/shopping/` | Ostoslistan siirtokoodi (QR-linkki), jota käyttävät työpöytä- ja puhelinsovellus |
| `src/stock/` | Kotivarasto: tapahtumat, saldot, ostoslista miinus varasto, syödyt ateriat (`stock_ops`, migraatio 050) |
| `src/sync/` | Salattu pilvisynkka koneen ja puhelimen välillä (GitHub Gist, AES-GCM) |
| `.github/workflows/` | CI-tarkistukset, Windows-julkaisu ja puhelinsovelluksen julkaisu GitHub Pagesiin |

Tietokanta tallentuu kansioon `%APPDATA%\fi.leevi.treenisovellus\treeni.db`.

## Tiekartta

1. ✅ Pohja: Tauri + React + SQLite, kolme välilehteä
2. ✅ Liikepankki ja 3D-animoidut liikeohjeet (50 liikettä, myös kuminauha-, koti- ja ryhtiliikkeet)
3. ✅ Automaattinen treeniohjelma, kalenteri, treenien kirjaus ja edistyminen
4. ✅ Ruokavalio: kalori- ja makrolaskuri, ruokavaliopohjat, automaattinen ateriasuunnitelma, ateriapäiväkirja ja painonseuranta
7. ✅ Venyttely ja liikkuvuus: 29 venytystä 3D-ohjein, automaattiset rutiinit, ohjattu venyttely, liikkuvuustesti ja taukomuistutus
8. ✅ Ryhti ja kotitreeni: ryhtiliikkeet ja ryhtiosio, ääniohjaus, tempometronomi ja kuntopiiri
9. ✅ Arki ja laatu: Tänään-etusivu, tietojen vienti, animaatioiden automaattitarkistus ja päästä päähän -testit
10. ✅ Puhelinsovellus: viikon ostoslista iPhonessa, siirto QR-koodilla
11. ✅ Selkeämpi käyttöliittymä: Tänään-koti, asetukset ⚙-sivulla, neljä päävälilehteä, muokkaustyökalut napin takana,
    leveällä näytöllä keskitetty sisältö, lisää sarakkeita ja automaattinen näkymän koko
12. ✅ Viivakoodit ja kotivarasto: skannaus kaupassa ruksii ostoslistan, salattu pilvisynkka (GitHub Gist)
    ja kotivarasto, joka lyhentää ostoslistaa

## 3D-animaatiot

Hahmo (`src/anim/mannequin.ts`) koostuu nivelistä, joita kierretään avainkehysten mukaan.
Animaatio (`src/anim/animations.ts`) on lista asentoja yhden toiston ajalta. Jalat ja kädet
voidaan naulata pisteisiin (esim. jalat lattiaan, kädet tankoon), jolloin nivelkulmat lasketaan
käänteiskinematiikalla. Uuden liikkeen lisääminen:

1. Lisää animaatio `ANIMATIONS`-listaan tiedostossa `src/anim/animations.ts`.
2. Lisää liike tiedostoon `src/data/exercises.ts` ja viittaa animaatioon `animation`-kentällä.
3. Tarkista asento selaimessa: `npm run dev` ja avaa `http://localhost:1420/dev/preview.html`,
   konsolissa `show("kyykky", 0.5)`.
4. `npm test` ajaa jokaisen animaation läpi (`src/anim/audit.ts`): raajat eivät saa mennä lattian
   läpi, naulattu jalka ei saa liukua, kädet yltävät kohteisiinsa, toisto päättyy alkuasentoon eikä
   mikään nivel nyki.

Kaikki liikkeet ja venytykset näkyvät yhdellä sivulla `http://localhost:1420/dev/gallery.html`:
neljä kuvaa toiston eri kohdista, tarkistuksen tulos ja klikkauksella iso katselin.

Venytykset (`src/anim/stretchAnimations.ts`) ovat pidettäviä animaatioita: `hold`-kenttä kertoo,
missä kohtaa hahmo pysyy asennossa hengittäen, ja pidon pituus tulee rutiinista. Toispuolinen
venytys kirjoitetaan vasemmalle puolelle, ja oikea toistetaan peilattuna (`show("kyyhkyasento", 0.5, null, true)`).
Polvet ja jalkaterät voi naulata lattiaan (`kneeAtL`, `footAtR` …), ja välineinä on tuoli, seinä/oviaukko ja kuminauha.

## Venyttely

- **Venytykset** löytyvät Liikkeet-välilehdeltä (valinta "Liikkeet | Venytykset"), ja "Kokeile" käynnistää
  yksittäisen venytyksen ajastimen kanssa.
- **Rutiinit** (`src/stretching/generator.ts`): taukojumppa, lantion asento, treenin jälkeen, lämmittely ja
  iltavenyttely. Generaattori valitsee venytykset, järjestyksen (seisten → lattialla → makuulla) ja pidot
  valittuun aikaan, ja liikkuvuustestin tulokset painottavat kireitä alueita.
- **Ohjattu venyttely**: koko ikkunan näkymä, siirtymäaika asentoon, puolen vaihto äänimerkillä ja
  automaattinen eteneminen. Välilyönti = tauko, → ohita, ← edellinen, Esc lopeta.
- **Tänään ja kalenteri**: päivän ehdotukset Tänään-näkymässä, venytellyt päivät kalenterissa, putki,
  viikon minuutit ja historia Treeni → Venyttely -näkymässä. Treenin päätteeksi "Venyttele 5 min".
- **Taukomuistutus**: työaikana muistutus nousta tuolilta; kortista alkaa taukojumppa suoraan.

## Treeniohjelma

Sovellus tekee ohjelman itse. Ensikäynnistyksellä kysytään taso (aloittelija, keskitaso, kokenut),
tavoite, treenipäivät ja välineet, ja generaattori (`src/training/generator.ts`) valitsee niiden
perusteella jaon (koko kroppa, ylä/ala tai push/pull/jalat), liikkeet liikemallien mukaan, sarjat,
toistoalueet, lepoajat ja arvioidut aloituspainot.

- **Kalenteri** (`src/training/schedule.ts`): ohjelman päivät kiertävät valittuina viikonpäivinä.
  Väliin jäänyt treeni siirtyy seuraavalle treenipäivälle.
- **Progressio** (`src/training/progression.ts`): kun kaikki sarjat menevät toistoalueen ylärajaan,
  paino nousee. Jos alaraja jää kahdesti vajaaksi, paino kevenee noin 10 %.
- **Omat välineet ja painot** (`src/training/inventory.ts`, Asetukset → Välineet):
  säädettävien käsipainojen pienin ja suurin paino ja säätöaskel (tai tanko ja levyt), kahvakuulat
  kiinteinä painoina ja kuminauha. Aloituspainot ja progressio käyttävät vain näitä painoja. Kun
  suurin paino tulee vastaan (esim. yksi 5 kg kahvakuula), progressio jatkuu toistoilla, sitten
  lisäsarjalla ja lopulta hitaammalla tempolla.
- **Jaksotus**: jakson (8 viikkoa) lopussa sovellus ehdottaa uutta jaksoa, joka vaihtaa apuliikkeet.
- **Päivän säädöt** (`src/training/adjust.ts`), jotka eivät muuta ohjelmaa:
  - *Paluu tauolta*: yli 10 päivän tauon jälkeen painot kevenevät 10–20 % ja palaavat 2–3 treenissä.
  - *Kevennysviikko*: jakson viimeinen viikko (tai etuajassa, jos vähintään kolme liikettä jumittaa):
    noin 40 % vähemmän sarjoja ja 10 % kevyemmät painot. Kevennystreenit eivät vaikuta progressioon.
  - *Lämmittely*: päivän ensimmäiseen painoliikkeeseen 50 % ja 75 % sarjat, sekä käsipainojen säätöohje.
  - *Aikabudjetti*: koko treeni, 45, 30 tai 20 minuuttia; apuliikkeiden sarjoja ja apuliikkeitä karsitaan.
- **Ryhtiosio** (`src/training/posture.ts`): jokaisen treenin loppuun kaksi lantion asentoa ja istumatyötä
  tukevaa liikettä (kuollut kärpänen, lintukoira, kylkilankku tai Pallof-punnerrus sekä pakaranosto, simpukka
  tai sivuaskeleet kuminauhalla), eri treeneissä eri liikkeet. Päällä aina, ei koskaan tai liikkuvuustestin
  mukaan (Asetukset → Treeni, myös ohjatussa aloituksessa). Ohjelma ei muutu, ja aikabudjetissa osio
  karsitaan vasta muiden apuliikkeiden jälkeen.
- **Treenin aikana**: liikkeen voi vaihtaa vain tähän treeniin, ja **Treenitila** näyttää liikkeen
  isona koko ikkunassa. Näppäimet: välilyönti = sarja tehty, ↑/↓ = toistot, ←/→ = paino,
  Enter = seuraava liike, T = tempometronomi, Esc = poistu.
- **Tempo** (`src/training/tempo.ts`): kun paino, toistot ja sarjat ovat täynnä, progressio ehdottaa
  tempoa 3-1-1-0. Treenitilan metronomi soittaa lasku- ja nostovaiheen ja laskee toistot; sen voi
  käynnistää käsin mille tahansa liikkeelle.
- **Ääniohjaus** (`src/voice.ts`, Asetukset → Ääni ja ilmoitukset): treenitilassa liike, sarja, toistot, paino ja
  levon loppu puheena, ohjatussa venyttelyssä venytys, puolen vaihto ja loppu. Vaatii Windowsin
  suomenkielisen puheäänen; ilman sitä käytetään äänimerkkejä.
- **Kuntopiiri** (`src/circuit/`, Tänään-sivu lepopäivinä): sovellus tekee 10, 15 tai 20 minuutin
  intervallipiirin omista välineistä (esim. kahvakuulaheilautus, goblet-kyykky, kuminauhasoutu,
  vuorikiipeilijä). Taso ratkaisee työ- ja lepoajat (30/30, 40/20 tai 45/15 s). Ohjattu tila näyttää
  liikkeen 3D-hahmona (levossa seuraavan), piippaa kolme viimeistä sekuntia ja kertoo liikkeet
  ääniohjauksella. Piiri kirjautuu historiaan ja kalenteriin omana tyyppinään eikä vaikuta
  voimaliikkeiden progressioon. Jos viikon treenejä jää väliin niin, ettei tavoite enää täyty,
  Tänään-etusivu ehdottaa piiriä lepopäivälle.
- **Tuntuma ja vire** (`src/training/prefs.ts`): liikkeen jälkeen valitaan kevyt, sopiva tai raskas;
  kevyen jälkeen paino nousee enemmän, raskaan jälkeen pysyy. Ennen treeniä kysytään uni ja energia
  (voi ohittaa tai kytkeä pois Asetuksissa); huonona päivänä apuliikkeistä lähtee sarja eivätkä painot nouse.
- **Vältettävät liikkeet**: liikkeen voi merkitä "Sattuu" tai "En tykkää", jolloin generaattori ja
  vaihtoehdot ohittavat sen. Merkinnät näkyvät ja poistuvat Asetuksissa.
- **Lihaskartta** (`src/training/muscles.ts`, Edistyminen): 3D-hahmo väritettynä viikon kovien
  sarjojen mukaan ja sarjat lihasryhmittäin. Generaattori tasapainottaa sarjat noin 10–20 sarjaan
  viikossa (aloittelijalle 6–20), ja Ohjelma-näkymä varoittaa epätasapainosta.
- **Tavoitteet** (`src/training/goals.ts`, Edistyminen): liikkeelle paino × toistot, toistot tai aika
  ja valinnainen takaraja. Arvio täyttymisestä lasketaan 8 viikon kehityksen trendistä; tila on
  aikataulussa, jäljessä tai saavutettu, ja saavutus näkyy treenin yhteenvedossa.
- **Viikkokatsaus** (`src/training/review.ts`, Tänään): edellisen viikon tehdyt ja suunnitellut
  treenit, uudet ennätykset, volyymin muutos sekä kirjattujen kalorien keskiarvo ja painon muutos.
  Kortti näkyy, kunnes sen sulkee.

## Muistutukset

Asetukset → Ääni ja ilmoitukset: treenipäivänä valittuna kellonaikana tulee Windows-ilmoitus, jos päivän
treeni on vielä tekemättä. Kun muistutukset ovat päällä, ikkunan sulkeminen pienentää sovelluksen
ilmaisinalueelle (kuvakkeen valikosta Avaa tai Lopeta). Sovelluksen voi myös käynnistää Windowsin
mukana pienennettynä ilmaisinalueelle. Pluginit: `tauri-plugin-notification`, `tauri-plugin-autostart`
ja Taurin `tray-icon`-ominaisuus (`src-tauri/src/tray.rs`).

## Varmuuskopiot

Sovellus tekee tietokannasta varmuuskopion automaattisesti kerran päivässä käynnistyessään ja aina
ennen kuin uusi versio päivittää tietokannan rakennetta. Automaattisista kopioista säilytetään 14
uusinta. Oletuskansio on `%APPDATA%\fi.leevi.treenisovellus\varmuuskopiot`.

Asetuksissa (Tiedot ja varmuuskopiot) voit

- tehdä kopion heti (**Tee varmuuskopio nyt**) ja nähdä viimeisimmän kopion ajan,
- vaihtaa kansion (**Vaihda kansio…**), esimerkiksi OneDrive-kansioon, jolloin kopiot siirtyvät
  myös pilveen,
- viedä kopion haluamaasi tiedostoon (**Vie tiedostoon…**),
- palauttaa datan kopiosta (**Palauta tiedostosta…** tai listan **Palauta…**). Ennen palautusta
  nykyisestä datasta tehdään vielä kopio, ja sovellus käynnistyy uudelleen. Vanhemmasta kopiosta
  puuttuvat tietokantapäivitykset ajetaan automaattisesti.

Uudelle koneelle siirtyminen: asenna sovellus, valitse sama varmuuskopiokansio ja palauta uusin kopio.

## Ruokavalio

Ruokavaliokin tehdään valmiiksi. Ensimmäisellä avauksella kysytään perustiedot (sukupuoli, syntymävuosi,
pituus, paino). Aktiivisuus päätellään treeniohjelman viikkotreeneistä ja tavoite treenitavoitteesta
ja painoindeksistä, joten ne ovat valmiiksi valittuina.

- **Laskuri** (`src/diet/calc.ts`): perusaineenvaihdunta Mifflin–St Jeor -kaavalla, kokonaiskulutus
  aktiivisuuskertoimella ja tavoitteen mukainen kaloriero. Makrot: proteiini g/kg, rasva % energiasta,
  loput hiilihydraatteja. Kolme ruokavaliopohjaa (rasvanpudotus, ylläpito, lihasmassan kasvatus) määräävät
  oletusmakrot ja ateriarytmin.
- **Ateriasuunnitelma** (`src/diet/planner.ts`): sovellus valitsee joka päivälle ateriat ateriapankista
  (`src/diet/meals.ts`) ja skaalaa annokset kaloritavoitteeseen. Sama ruoka ei toistu peräkkäisinä päivinä.
  Tänään-sivulla ja Ruokavalio → Päivä -näkymässä ateria kirjataan yhdellä painalluksella ("Söin tämän"), ja viikkonäkymä kokoaa ostoslistan.
- **Hinta ja allergiat** (`src/diet/filter.ts`): Asetukset → Ruokavalio -ryhmässä voi jättää kalliit
  ruoat pois sekä rastittaa allergeeneja ja yksittäisiä ruokia, joita ei syö. Suunnitelma korvaa ne saman
  korvausryhmän ruoalla, jonka makrojakauma on lähimpänä (esim. lohi → seiti, banaani → omena). Jos
  korvaajaa ei ole, ateriaa ei ehdoteta. Asetus tallentuu settings-tauluun (`diet.filter`).
- **Satsiruoat ja talous** (`src/diet/household.ts`, satsiketju `planner.ts`:ssa): lämpimillä ruoilla on
  vuoan tai kattilan resepti kaupan pakkauskoista (`pot` tiedostossa `meals.ts`, pakkaukset `PACKS`
  tiedostossa `foods.ts`). Sovellus kokkaa satsin noin kahdeksi päiväksi koko taloudelle (tarvittaessa
  tuplana), ja tähteet täyttävät seuraavat lounaat ja päivälliset. Talouden muut syöjät ja satsiaterioiden
  valinta ovat Asetukset → Ruokavalio -ryhmässä (`diet.household`). Ostoslistalla satsi on kerran koko
  talouden määränä ja pakkauksina myytävät ruoat pakkauksina.
- **Elintarvikkeet** (`src/diet/foods.ts`): noin sata yleistä elintarviketta, ravintoarvot per 100 g.
  Omia elintarvikkeita voi lisätä pakkauksen tiedoista. Lisäksi haussa on Finelin (THL) koko aineisto,
  noin 4 000 elintarviketta (`src/diet/fineli.ts`, data `src/data/fineli.json`, lisenssi CC BY 4.0).
  Aineiston päivitys: lataa Finelin peruspaketti osoitteesta https://fineli.fi/fineli/fi/avoin-data,
  pura zip ja aja `node scripts/fineli.mjs <purettu kansio>`.
- **Painonseuranta** (`src/diet/weight.ts`): uusin punnitus päivittää laskurin. Kun punnituksia on parin
  viikon ajalta, sovellus vertaa painon trendiä tavoitteeseen ja ehdottaa kaloritavoitteen korjausta.
- **Mukautuva kaloritavoite** (`src/diet/adapt.ts`): kun syötyjä kaloreita on kirjattu vähintään
  10 päivältä kahden viikon ajalta, todellinen kulutus lasketaan syödystä energiasta ja painon trendistä
  (alle 800 kcal:n päivät jätetään vajaina pois). Tavoite päivittyy kahden viikon välein; muutos ja syy
  näkyvät Ruokavalio-välilehdellä, ja muutoksen voi hylätä.
- **Treeni- ja lepopäivät** (`cycleTargets` tiedostossa `src/diet/calc.ts`): treenikalenterin
  treenipäivinä noin 10 % enemmän energiaa ja lepopäivinä vastaavasti vähemmän, viikon summa pysyy
  samana. Ero tehdään hiilihydraateilla. Kytketään pois Asetukset → Ruokavalio.
- **Yksi tavoite** (rasvanpudotus, ylläpito, lihasmassa) valitaan Asetukset → Minä ja tavoite, ja se näkyy
  myös Treeni-välilehdellä. Pudotuksessa apuliikkeiden sarjoja on noin 20 % vähemmän ja painot pidetään,
  vaikka toistot jäisivät vajaaksi; massakaudella apuliikkeiden sarjoja on noin 20 % enemmän. Tavoitteen
  vaihto ehdottaa uutta jaksoa.

## Puhelinsovellus (iPhone)

Viikon ostoslista kulkee kauppaan puhelimessa. Puhelinsovellus on verkkosovellus (PWA), joka lisätään
iPhonen Koti-valikkoon, joten Macia, App Storea tai Apple-kehittäjätiliä ei tarvita. Osoite on
https://leevi-peltonen.github.io/treenisovellus/ (GitHub Pages, julkaistaan automaattisesti
`main`-haarasta työnkululla `.github/workflows/pages.yml`).

**Asennus (kerran):**
1. Avaa työpöytäsovelluksessa Ruokavalio → Viikko → **Vie puhelimeen**.
2. Skannaa QR-koodi iPhonen kameralla ja avaa linkki Safarissa.
3. Valitse Safarissa **Jaa → Lisää Koti-valikkoon**. Koti-valikon Ostoslista aukeaa omana sovelluksenaan
   ja toimii ilman nettiä.

**Joka viikko:** Vie puhelimeen → avaa Ostoslista-sovellus → **Skannaa**. Skannaus tehdään sovelluksen
sisältä, koska iPhonen kamera avaa linkit Safariin, jolla on eri tallennustila kuin Koti-valikon
sovelluksella.

- Lista on pakattu QR-koodin linkin `#`-osaan (`src/shopping/shareCode.ts`), joka ei lähde palvelimelle.
  Lista ja ruksit tallentuvat puhelimeen (`localStorage`). Ilman pilvisynkkaa mitään ei siirry takaisin koneelle.
- Puhelimessa tuotteet ruksitaan napautuksella, kerätyt voi piilottaa ja omia tuotteita (esim. maito) voi
  lisätä. Kun saman viikon lista tuodaan uudelleen, ruksit ja omat tuotteet säilyvät. Yli neljä viikkoa
  vanhat listat poistuvat itsestään.
- **Skannaus kaupassa:** Skannaa-napin takana kamera lukee myös tuotteiden viivakoodit (EAN-13/EAN-8)
  `barcode-detector`-kirjastolla (zxing-wasm, wasm-tiedosto tarjoillaan sovelluksen omasta osoitteesta ja
  toimii ilman nettiä). Kun tuote laitetaan koriin ja skannataan, listan rivi saa edistymisen (esim. 1/2)
  ja ruksitaan, kun kaikki pakkaukset on skannattu. Peru-nappi peruu viimeisen skannauksen.
- **Uusi viivakoodi** opitaan kerran (`mobile/src/barcode.ts`, `localStorage`-avain `viivakoodit.v1`):
  Open Food Facts ehdottaa nimeä, ja valitaan vastaava ruoka sekä pakkauksen syötävät grammat
  (oletus ruoan kauppapakkauksesta). Ei-ruoan voi yhdistää omaan tuotteeseen. Kaupan omille
  2-alkuisille koodeille (punnitut tuotteet) kysytään ruoka ja paino joka kerta.
- Siirtomuodon versio 2 kuljettaa riveillä ruoan tunnisteen ja grammat; puhelin avaa myös version 1 listat.
- Kehitys: `npm run dev:mobile` → http://localhost:1430/treenisovellus/. Service worker (offline) on
  käytössä vain buildissa: `npm run build:mobile` ja `npx vite preview -c vite.mobile.config.ts`.

### Kotivarasto ja pilvisynkka

- **Käyttöönotto:** työpöydän Asetukset → **Puhelin ja pilvi** → Luo token GitHubissa (hienojakoinen token,
  vain Gists-oikeus, voimassa vuoden) → liitä token → Ota käyttöön → skannaa näkyvä QR-koodi puhelimen
  Skannaa-napilla. Sovellus luo yhden salaisen gistin, jossa varasto, opitut viivakoodit ja viikon
  ostoslistat ovat AES-GCM-salattuina. Token, gistin tunniste ja avain ovat vain laitteilla (koneella
  `settings`-taulussa, joten ne ovat myös paikallisissa varmuuskopioissa; puhelimessa `localStorage`ssa).
- **Varasto on tapahtumaloki** (`src/stock/stock.ts`): osto (skannaus kaupassa), koti (skannaus kotona tai
  käsin lisäys), syöty, asetus (korjaus, "Loppui") ja peru. Laitteet yhdistävät tapahtumat tunnisteen
  mukaan, joten molemmat voivat muuttaa varastoa yhtä aikaa ja ilman verkkoa. Yli 60 päivää vanhat
  tapahtumat tiivistetään saldoksi. Yksikkö on syötävät grammat, kuten ostoslistassa.
- **Ostoslista miinus varasto:** Ruokavalio → Viikko vähentää kotivaraston ostoslistasta ("Vähennä
  kotivarasto"), ja kokonaan kotoa löytyvät näkyvät ryhmässä "Kotona jo". Kuluvan ja tulevien viikkojen
  lista lähtee pilveen puhelimelle, kun Viikko-näkymä avataan ja lista muuttuu.
- **Syödyt ateriat:** "Söin tämän" vähentää suunnitelman aterian ainekset varastosta (satsiruoan
  kokkauskerta koko satsin, tähde ei mitään). Kirjauksen poisto palauttaa ne.
- **Puhelimessa** on Lista- ja Varasto-näkymä sekä skannaustilat Kaupassa (ruksii listan ja lisää
  varastoon) ja Kotona (lisää pakkauksen varastoon ja lyhentää listaa). Synkka tapahtuu avattaessa,
  etualalle palatessa ja hetki muutoksen jälkeen; koneella myös viiden minuutin välein.
