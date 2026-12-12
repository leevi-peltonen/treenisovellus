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

Yksikkötestit (ohjelmageneraattori, kalenteri, progressio, tilastot, kalorilaskuri, ateriasuunnitelma, painotrendi): `npm test`.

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
| `src/views/` | Treeni, Liikkeet, Ruokavalio |
| `src/views/training/` | Ohjattu aloitus, Tänään, kalenteri, ohjelman säätö, treenin kirjaus, historia, edistyminen |
| `src/training/` | Treenilogiikka: ohjelmageneraattori, kalenteri, progressio, tilastot ja tietokantafunktiot |
| `src/views/diet/` | Ruokavalion ohjattu aloitus, Tänään (päiväkirja), Viikko ja ostoslista, Paino, Ruoat, Tavoitteet |
| `src/diet/` | Ruokavaliologiikka: kalori- ja makrolaskuri, elintarvikkeet, ateriapankki, ateriasuunnittelija, painotrendi ja tietokantafunktiot |
| `src/db.ts` | Tietokantayhteys frontendista |
| `src/devDb.ts` | Selaimen testitietokanta (sql.js), kun sovellusta ajetaan ilman Tauria |
| `src/data/exercises.ts` | Liikepankki: nimet, lihasryhmät, ohjeet |
| `src/anim/` | 3D-hahmo, animaatiomoottori ja liikkeiden animaatiot (three.js) |
| `src/components/ExerciseViewer.tsx` | 3D-katselin |
| `dev/preview.html` | Animaatioiden kehitysnäkymä (`npm run dev` → `/dev/preview.html`) |
| `src-tauri/src/lib.rs` | Tauri-sovellus ja migraatioiden rekisteröinti |
| `src-tauri/migrations/` | SQLite-skeema |
| `src/components/UpdateBanner.tsx` | Päivitysilmoitus: uuden version tarkistus, varmuuskopio ja asennus |
| `.github/workflows/` | CI-tarkistukset ja Windows-julkaisu |

Tietokanta tallentuu kansioon `%APPDATA%\fi.leevi.treenisovellus\treeni.db`.

## Tiekartta

1. ✅ Pohja: Tauri + React + SQLite, kolme välilehteä
2. ✅ Liikepankki ja 3D-animoidut liikeohjeet (30 liikettä)
3. ✅ Automaattinen treeniohjelma, kalenteri, treenien kirjaus ja edistyminen
4. ✅ Ruokavalio: kalori- ja makrolaskuri, ruokavaliopohjat, automaattinen ateriasuunnitelma, ateriapäiväkirja ja painonseuranta

## 3D-animaatiot

Hahmo (`src/anim/mannequin.ts`) koostuu nivelistä, joita kierretään avainkehysten mukaan.
Animaatio (`src/anim/animations.ts`) on lista asentoja yhden toiston ajalta. Jalat ja kädet
voidaan naulata pisteisiin (esim. jalat lattiaan, kädet tankoon), jolloin nivelkulmat lasketaan
käänteiskinematiikalla. Uuden liikkeen lisääminen:

1. Lisää animaatio `ANIMATIONS`-listaan tiedostossa `src/anim/animations.ts`.
2. Lisää liike tiedostoon `src/data/exercises.ts` ja viittaa animaatioon `animation`-kentällä.
3. Tarkista asento selaimessa: `npm run dev` ja avaa `http://localhost:1420/dev/preview.html`,
   konsolissa `show("kyykky", 0.5)`.

## Treeniohjelma

Sovellus tekee ohjelman itse. Ensikäynnistyksellä kysytään taso (aloittelija, keskitaso, kokenut),
tavoite, treenipäivät ja välineet, ja generaattori (`src/training/generator.ts`) valitsee niiden
perusteella jaon (koko kroppa, ylä/ala tai push/pull/jalat), liikkeet liikemallien mukaan, sarjat,
toistoalueet, lepoajat ja arvioidut aloituspainot.

- **Kalenteri** (`src/training/schedule.ts`): ohjelman päivät kiertävät valittuina viikonpäivinä.
  Väliin jäänyt treeni siirtyy seuraavalle treenipäivälle.
- **Progressio** (`src/training/progression.ts`): kun kaikki sarjat menevät toistoalueen ylärajaan,
  paino nousee. Jos alaraja jää kahdesti vajaaksi, paino kevenee noin 10 %.
- **Jaksotus**: jakson (8 viikkoa) lopussa sovellus ehdottaa uutta jaksoa, joka vaihtaa apuliikkeet.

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
  Tänään-näkymässä ateria kirjataan yhdellä painalluksella ("Söin tämän"), ja viikkonäkymä kokoaa ostoslistan.
- **Elintarvikkeet** (`src/diet/foods.ts`): noin sata yleistä elintarviketta, ravintoarvot per 100 g.
  Omia elintarvikkeita voi lisätä pakkauksen tiedoista.
- **Painonseuranta** (`src/diet/weight.ts`): uusin punnitus päivittää laskurin. Kun punnituksia on parin
  viikon ajalta, sovellus vertaa painon trendiä tavoitteeseen ja ehdottaa kaloritavoitteen korjausta.
