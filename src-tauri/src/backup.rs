//! Tietokannan varmuuskopiot (#27).
//!
//! Itse kopio tehdään frontendista `VACUUM INTO` -lauseella, koska se antaa eheän kopion
//! myös silloin, kun tietokanta on auki. Tämä moduuli hoitaa sen, mihin SQL ei pysty:
//! varmuuskopiokansion asetuksen, kopioiden listauksen ja siivouksen, palautuksen
//! seuraavalla käynnistyksellä sekä kopion ennen uusien migraatioiden ajoa.

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Manager, Runtime};

/// Tietokantatiedoston nimi sovelluksen asetuskansiossa (sama kuin `DB_URL`).
pub(crate) const DB_FILE: &str = "treeni.db";
const CONFIG_FILE: &str = "varmuuskopio.json";
const PENDING_RESTORE: &str = "palautus-odottaa.db";
const MIGRATION_MARKER: &str = "migraatiot.txt";
const SQLITE_HEADER: &[u8] = b"SQLite format 3\0";

#[derive(Serialize, Deserialize, Default)]
struct Config {
    /// Käyttäjän valitsema kansio; `None` = oletuskansio sovelluksen datakansiossa.
    dir: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupFile {
    name: String,
    path: String,
    size: u64,
    modified_ms: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo {
    dir: String,
    default_dir: String,
    custom: bool,
    files: Vec<BackupFile>,
}

/// Kansio, jossa tauri-plugin-sql pitää tietokantaa (Windowsilla %APPDATA%\fi.leevi.treenisovellus).
fn data_dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    app.path().app_config_dir().map_err(|e| e.to_string())
}

fn read_config(data: &Path) -> Config {
    fs::read_to_string(data.join(CONFIG_FILE))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn default_dir(data: &Path) -> PathBuf {
    data.join("varmuuskopiot")
}

fn backup_dir(data: &Path) -> PathBuf {
    read_config(data).dir.map(PathBuf::from).unwrap_or_else(|| default_dir(data))
}

fn is_sqlite(path: &Path) -> bool {
    use std::io::Read;
    let mut buf = [0u8; 16];
    fs::File::open(path).and_then(|mut f| f.read_exact(&mut buf)).is_ok() && buf == SQLITE_HEADER
}

/// UTC-aikaleima tiedostonimeen ilman lisäriippuvuuksia, esim. "2026-12-12_18-30-05".
fn utc_stamp() -> String {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let (days, rem) = ((secs / 86_400) as i64, secs % 86_400);
    // Howard Hinnantin civil_from_days
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02}_{:02}-{:02}-{:02}", rem / 3600, rem % 3600 / 60, rem % 60)
}

fn modified_ms(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn list_files(dir: &Path) -> Vec<BackupFile> {
    let mut files: Vec<BackupFile> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().to_string();
            let meta = entry.metadata().ok()?;
            (meta.is_file() && name.ends_with(".db")).then(|| BackupFile {
                path: entry.path().to_string_lossy().to_string(),
                size: meta.len(),
                modified_ms: modified_ms(&meta),
                name,
            })
        })
        .collect();
    files.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms).then(b.name.cmp(&a.name)));
    files
}

/// Kopioi suljetun tietokannan (ja mahdollisen WAL-tiedoston) varmuuskopiokansioon
/// nimellä `<etuliite>-<aikaleima>.db`.
pub(crate) fn copy_db(data: &Path, prefix: &str) -> Result<(), String> {
    let dir = backup_dir(data);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let target = dir.join(format!("{prefix}-{}.db", utc_stamp()));
    fs::copy(data.join(DB_FILE), &target).map_err(|e| e.to_string())?;
    let wal = data.join(format!("{DB_FILE}-wal"));
    if wal.exists() {
        fs::copy(&wal, format!("{}-wal", target.to_string_lossy())).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Kopioi tietokannan (ja mahdollisen WAL-tiedoston) ennen kuin uudet migraatiot ajetaan.
/// Tietokanta ei ole tässä vaiheessa vielä auki, joten tiedostokopio on eheä.
fn backup_before_migrations(data: &Path, migration_count: usize) -> Result<(), String> {
    let marker = data.join(MIGRATION_MARKER);
    let db = data.join(DB_FILE);
    let previous = fs::read_to_string(&marker).ok().and_then(|s| s.trim().parse::<usize>().ok());
    if db.exists() && previous != Some(migration_count) {
        copy_db(data, "ennen-paivitysta")?;
    }
    if data.exists() {
        fs::write(&marker, migration_count.to_string()).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Ottaa odottavan palautuksen käyttöön ennen kuin tietokanta avataan.
fn apply_pending_restore(data: &Path) -> Result<(), String> {
    let pending = data.join(PENDING_RESTORE);
    if !pending.exists() {
        return Ok(());
    }
    for suffix in ["-wal", "-shm"] {
        let _ = fs::remove_file(data.join(format!("{DB_FILE}{suffix}")));
    }
    let db = data.join(DB_FILE);
    if db.exists() {
        fs::remove_file(&db).map_err(|e| e.to_string())?;
    }
    let pending_wal = data.join(format!("{PENDING_RESTORE}-wal"));
    if pending_wal.exists() {
        fs::rename(&pending_wal, data.join(format!("{DB_FILE}-wal"))).map_err(|e| e.to_string())?;
    }
    fs::rename(&pending, &db).map_err(|e| e.to_string())
}

/// Plugin, jonka käynnistys ajetaan ennen tietokantapluginia: palautus ja kopio ennen migraatioita.
pub fn init<R: Runtime>(migration_count: usize) -> TauriPlugin<R> {
    Builder::new("varmuuskopio")
        .setup(move |app, _api| {
            match data_dir(app) {
                Ok(data) => {
                    if let Err(e) = apply_pending_restore(&data) {
                        eprintln!("Varmuuskopion palautus epäonnistui: {e}");
                    }
                    if let Err(e) = backup_before_migrations(&data, migration_count) {
                        eprintln!("Varmuuskopio ennen päivitystä epäonnistui: {e}");
                    }
                }
                Err(e) => eprintln!("Datakansiota ei löytynyt: {e}"),
            }
            Ok(())
        })
        .build()
}

#[tauri::command]
pub fn backup_info(app: AppHandle) -> Result<BackupInfo, String> {
    let data = data_dir(&app)?;
    let dir = backup_dir(&data);
    Ok(BackupInfo {
        files: list_files(&dir),
        dir: dir.to_string_lossy().to_string(),
        default_dir: default_dir(&data).to_string_lossy().to_string(),
        custom: read_config(&data).dir.is_some(),
    })
}

/// Palauttaa polun uudelle kopiolle varmuuskopiokansiossa (kansio luodaan tarvittaessa).
#[tauri::command]
pub fn backup_target(app: AppHandle, name: String) -> Result<String, String> {
    let safe = name.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c));
    if !safe || !name.ends_with(".db") || name.starts_with('.') {
        return Err(format!("Virheellinen tiedostonimi: {name}"));
    }
    let dir = backup_dir(&data_dir(&app)?);
    fs::create_dir_all(&dir).map_err(|e| format!("Kansiota {} ei voi luoda: {e}", dir.display()))?;
    let path = dir.join(name);
    if path.exists() {
        fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(path.to_string_lossy().to_string())
}

/// Vaihtaa varmuuskopiokansion; `None` palauttaa oletuskansion.
#[tauri::command]
pub fn set_backup_dir(app: AppHandle, dir: Option<String>) -> Result<(), String> {
    let data = data_dir(&app)?;
    if let Some(d) = &dir {
        fs::create_dir_all(d).map_err(|e| format!("Kansiota {d} ei voi käyttää: {e}"))?;
    }
    fs::create_dir_all(&data).map_err(|e| e.to_string())?;
    let json = serde_json::to_string(&Config { dir }).map_err(|e| e.to_string())?;
    fs::write(data.join(CONFIG_FILE), json).map_err(|e| e.to_string())
}

/// Poistaa vanhimmat kopiot, joiden nimi alkaa `prefix`, niin että `keep` uusinta jää.
#[tauri::command]
pub fn prune_backups(app: AppHandle, prefix: String, keep: usize) -> Result<usize, String> {
    if prefix.is_empty() {
        return Err("Etuliite puuttuu".into());
    }
    let dir = backup_dir(&data_dir(&app)?);
    let old: Vec<BackupFile> = list_files(&dir).into_iter().filter(|f| f.name.starts_with(&prefix)).skip(keep).collect();
    for f in &old {
        fs::remove_file(&f.path).map_err(|e| e.to_string())?;
        let _ = fs::remove_file(format!("{}-wal", f.path));
    }
    Ok(old.len())
}

/// Kopioi varmuuskopion käyttäjän valitsemaan paikkaan (vienti).
#[tauri::command]
pub fn export_backup(from: String, to: String) -> Result<(), String> {
    if !is_sqlite(Path::new(&from)) {
        return Err("Lähde ei ole SQLite-tietokanta".into());
    }
    fs::copy(&from, &to).map(|_| ()).map_err(|e| format!("Vienti epäonnistui: {e}"))
}

/// Merkitsee varmuuskopion palautettavaksi ja käynnistää sovelluksen uudelleen.
/// Palautus tehdään käynnistyksessä ennen tietokannan avaamista, ja vanhemmasta kopiosta
/// puuttuvat migraatiot ajetaan normaalisti sen päälle.
#[tauri::command]
pub fn restore_backup(app: AppHandle, path: String) -> Result<(), String> {
    let src = Path::new(&path);
    if !is_sqlite(src) {
        return Err("Valittu tiedosto ei ole treenisovelluksen tietokanta (SQLite).".into());
    }
    let data = data_dir(&app)?;
    let _ = fs::remove_file(data.join(format!("{PENDING_RESTORE}-wal")));
    fs::copy(src, data.join(PENDING_RESTORE)).map_err(|e| e.to_string())?;
    let wal = PathBuf::from(format!("{path}-wal"));
    if wal.exists() {
        // WAL-tiedostollinen kopio (ennen päivitystä otettu): yhdistetään kopioimalla sekin.
        fs::copy(&wal, data.join(format!("{PENDING_RESTORE}-wal"))).map_err(|e| e.to_string())?;
    }
    app.restart()
}
