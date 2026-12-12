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

Yksikkötestit (ohjelmageneraattori, kalenteri, progressio, tilastot): `npm test`.

Asennettava versio (`.msi` / `.exe`) tehdään komennolla `npm run tauri build`; tulos löytyy kansiosta `src-tauri/target/release/bundle/`.

## Rakenne

| Polku | Sisältö |
| --- | --- |
| `src/App.tsx` | Pääikkuna ja välilehdet |
| `src/views/` | Treeni, Liikkeet, Ruokavalio |
| `src/views/training/` | Ohjattu aloitus, Tänään, kalenteri, ohjelman säätö, treenin kirjaus, historia, edistyminen |
| `src/training/` | Treenilogiikka: ohjelmageneraattori, kalenteri, progressio, tilastot ja tietokantafunktiot |
| `src/db.ts` | Tietokantayhteys frontendista |
| `src/devDb.ts` | Selaimen testitietokanta (sql.js), kun sovellusta ajetaan ilman Tauria |
| `src/data/exercises.ts` | Liikepankki: nimet, lihasryhmät, ohjeet |
| `src/anim/` | 3D-hahmo, animaatiomoottori ja liikkeiden animaatiot (three.js) |
| `src/components/ExerciseViewer.tsx` | 3D-katselin |
| `dev/preview.html` | Animaatioiden kehitysnäkymä (`npm run dev` → `/dev/preview.html`) |
| `src-tauri/src/lib.rs` | Tauri-sovellus ja migraatioiden rekisteröinti |
| `src-tauri/migrations/` | SQLite-skeema |

Tietokanta tallentuu kansioon `%APPDATA%\fi.leevi.treenisovellus\treeni.db`.

## Tiekartta

1. ✅ Pohja: Tauri + React + SQLite, kolme välilehteä
2. ✅ Liikepankki ja 3D-animoidut liikeohjeet (30 liikettä)
3. ✅ Automaattinen treeniohjelma, kalenteri, treenien kirjaus ja edistyminen
4. Ruokavaliot: kalori- ja makrolaskuri, pohjat, ateriapäiväkirja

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
