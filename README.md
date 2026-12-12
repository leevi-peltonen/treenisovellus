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

Asennettava versio (`.msi` / `.exe`) tehdään komennolla `npm run tauri build`; tulos löytyy kansiosta `src-tauri/target/release/bundle/`.

## Rakenne

| Polku | Sisältö |
| --- | --- |
| `src/App.tsx` | Pääikkuna ja välilehdet |
| `src/views/` | Liikkeet, Treeniohjelma, Ruokavalio |
| `src/db.ts` | Tietokantayhteys frontendista |
| `src-tauri/src/lib.rs` | Tauri-sovellus ja migraatioiden rekisteröinti |
| `src-tauri/migrations/` | SQLite-skeema |

Tietokanta tallentuu kansioon `%APPDATA%\fi.leevi.treenisovellus\treeni.db`.

## Tiekartta

1. ✅ Pohja: Tauri + React + SQLite, kolme välilehteä
2. Liikepankki ja 3D-animoidut liikeohjeet
3. Treeniohjelman luonti ja treenien kirjaus
4. Ruokavaliot: kalori- ja makrolaskuri, pohjat, ateriapäiväkirja
