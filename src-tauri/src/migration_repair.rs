//! Migraatioiden tarkisteiden korjaus rivinvaihtojen takia.
//!
//! sqlx tallentaa jokaisesta ajetusta migraatiosta SQL-tekstin SHA-384-tarkisteen ja kieltäytyy
//! käynnistymästä ("migration N was previously applied but has been modified"), jos teksti on
//! muuttunut. Windowsilla git voi muuttaa migraatiotiedostojen rivinvaihdot CRLF:ksi
//! (`core.autocrlf`), jolloin `include_str!` upottaa eri tavut kuin toisessa kloonissa tai
//! GitHub Actionsin käännöksessä, vaikka SQL on sama. Siksi `lib.rs` normalisoi upotetun SQL:n
//! LF-rivinvaihtoihin, ja tämä moduuli päivittää vanhan tietokannan tarkisteet vastaamaan sitä.
//!
//! Tarkiste päivitetään vain, jos tallennettu arvo on täsmälleen saman migraation SQL toisilla
//! rivinvaihdoilla. Aidosti muuttunutta migraatiota ei hyväksytä.

use sha2::{Digest, Sha384};
use sqlx::sqlite::{SqliteConnectOptions, SqliteConnection};
use sqlx::{Connection, Row};
use std::path::Path;
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{Manager, Runtime};

use crate::backup;

/// Muuttaa rivinvaihdot LF-muotoon, jotta tarkiste ei riipu git-asetuksista.
pub fn normalize(sql: &str) -> String {
    sql.replace("\r\n", "\n")
}

fn checksum(sql: &str) -> Vec<u8> {
    Sha384::digest(sql.as_bytes()).to_vec()
}

/// Etsii tietokannasta migraatiot, joiden tarkiste vastaa samaa SQL:ää CRLF-rivinvaihdoilla,
/// ja palauttaa niiden versiot sekä oikeat (LF-)tarkisteet.
async fn find_mismatches(
    conn: &mut SqliteConnection,
    migrations: &[(i64, String)],
) -> Result<Vec<(i64, Vec<u8>)>, sqlx::Error> {
    let has_table: Option<i64> = sqlx::query_scalar(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_sqlx_migrations'",
    )
    .fetch_optional(&mut *conn)
    .await?;
    if has_table.is_none() {
        return Ok(Vec::new());
    }
    let rows = sqlx::query("SELECT version, checksum FROM _sqlx_migrations")
        .fetch_all(&mut *conn)
        .await?;
    let mut fixes = Vec::new();
    for row in rows {
        let version: i64 = row.try_get("version")?;
        let stored: Vec<u8> = row.try_get("checksum")?;
        let Some((_, sql)) = migrations.iter().find(|(v, _)| *v == version) else {
            continue;
        };
        let expected = checksum(sql);
        if stored != expected && stored == checksum(&sql.replace('\n', "\r\n")) {
            fixes.push((version, expected));
        }
    }
    Ok(fixes)
}

async fn repair(db: &Path, data: &Path, migrations: &[(i64, String)]) -> Result<usize, String> {
    let options = SqliteConnectOptions::new().filename(db);
    let mut conn = SqliteConnection::connect_with(&options).await.map_err(|e| e.to_string())?;
    let fixes = find_mismatches(&mut conn, migrations).await.map_err(|e| e.to_string())?;
    if fixes.is_empty() {
        conn.close().await.map_err(|e| e.to_string())?;
        return Ok(0);
    }
    // Kopio ennen muutosta; yhteys suljetaan ensin, jotta tiedostokopio on eheä.
    conn.close().await.map_err(|e| e.to_string())?;
    backup::copy_db(data, "ennen-tarkistekorjausta")?;
    let mut conn = SqliteConnection::connect_with(&options).await.map_err(|e| e.to_string())?;
    let mut tx = conn.begin().await.map_err(|e| e.to_string())?;
    for (version, expected) in &fixes {
        sqlx::query("UPDATE _sqlx_migrations SET checksum = $1 WHERE version = $2")
            .bind(expected)
            .bind(version)
            .execute(&mut *tx)
            .await
            .map_err(|e| e.to_string())?;
    }
    tx.commit().await.map_err(|e| e.to_string())?;
    conn.close().await.map_err(|e| e.to_string())?;
    Ok(fixes.len())
}

/// Plugin, joka korjaa tarkisteet ennen kuin tietokantaplugin ajaa migraatiot.
/// `migrations` on (versio, normalisoitu SQL) jokaisesta rekisteröidystä migraatiosta.
pub fn init<R: Runtime>(migrations: Vec<(i64, String)>) -> TauriPlugin<R> {
    Builder::new("migraatiokorjaus")
        .setup(move |app, _api| {
            let Ok(data) = app.path().app_config_dir() else {
                return Ok(());
            };
            let db = data.join(backup::DB_FILE);
            if db.exists() {
                match tauri::async_runtime::block_on(repair(&db, &data, &migrations)) {
                    Ok(0) => {}
                    Ok(n) => eprintln!("Korjattiin {n} migraation tarkiste (rivinvaihdot)."),
                    Err(e) => eprintln!("Migraatioiden tarkisteiden korjaus epäonnistui: {e}"),
                }
            }
            Ok(())
        })
        .build()
}
