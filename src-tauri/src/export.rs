//! Tietojen vienti (#92): kirjoittaa frontendin muodostamat CSV- ja JSON-tiedostot
//! käyttäjän valitseman kansion alle omaan alikansioonsa. Tietokantaa ei muuteta.

use serde::Deserialize;
use std::fs;
use std::path::Path;

#[derive(Deserialize)]
pub struct ExportFile {
    name: String,
    content: String,
}

fn safe_name(name: &str, exts: &[&str]) -> bool {
    !name.is_empty()
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c))
        && exts.iter().any(|e| name.ends_with(e))
}

/// Kirjoittaa tiedostot kansioon `dir/folder`. Jos kansio on jo olemassa, nimeen lisätään
/// numero, jotta aiempaa vientiä ei kirjoiteta yli. Palauttaa luodun kansion polun.
#[tauri::command]
pub fn write_export(dir: String, folder: String, files: Vec<ExportFile>) -> Result<String, String> {
    if !safe_name(&folder, &[""]) || folder.contains('.') {
        return Err(format!("Virheellinen kansion nimi: {folder}"));
    }
    let base = Path::new(&dir);
    if !base.is_dir() {
        return Err(format!("Kansiota {dir} ei löydy"));
    }
    let mut target = base.join(&folder);
    let mut n = 2;
    while target.exists() {
        target = base.join(format!("{folder}-{n}"));
        n += 1;
    }
    fs::create_dir_all(&target)
        .map_err(|e| format!("Kansiota {} ei voi luoda: {e}", target.display()))?;
    for f in files {
        if !safe_name(&f.name, &[".csv", ".json"]) {
            return Err(format!("Virheellinen tiedostonimi: {}", f.name));
        }
        fs::write(target.join(&f.name), f.content.as_bytes())
            .map_err(|e| format!("Tiedostoa {} ei voi kirjoittaa: {e}", f.name))?;
    }
    Ok(target.to_string_lossy().to_string())
}
