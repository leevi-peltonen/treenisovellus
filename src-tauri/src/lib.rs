use tauri_plugin_sql::{Migration, MigrationKind};

mod backup;
mod export;
mod migration_repair;
mod tray;

/// Tietokannan nimi. Tiedosto tallentuu sovelluksen datakansioon
/// (Windowsilla %APPDATA%\fi.leevi.treenisovellus\treeni.db).
pub const DB_URL: &str = "sqlite:treeni.db";

/// Migraation SQL LF-rivinvaihdoilla: sqlx:n tarkiste ei saa riippua siitä, millä
/// git-asetuksilla lähdekoodi on haettu (ks. `migration_repair`).
fn lf(sql: &'static str) -> &'static str {
    if sql.contains('\r') {
        Box::leak(migration_repair::normalize(sql).into_boxed_str())
    } else {
        sql
    }
}

fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "init",
            sql: lf(include_str!("../migrations/001_init.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "exercise_slug",
            sql: lf(include_str!("../migrations/002_exercise_slug.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "training",
            sql: lf(include_str!("../migrations/003_training.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "diet",
            sql: lf(include_str!("../migrations/004_diet.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "workout_flags",
            sql: lf(include_str!("../migrations/005_workout_flags.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "custom_exercises",
            sql: lf(include_str!("../migrations/006_custom_exercises.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "exercise_feel",
            sql: lf(include_str!("../migrations/007_exercise_feel.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "exercise_prefs",
            sql: lf(include_str!("../migrations/008_exercise_prefs.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "readiness",
            sql: lf(include_str!("../migrations/009_readiness.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "goals",
            sql: lf(include_str!("../migrations/010_goals.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 20,
            description: "stretching",
            sql: lf(include_str!("../migrations/020_stretching.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 21,
            description: "mobility_tests",
            sql: lf(include_str!("../migrations/021_mobility_tests.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 40,
            description: "circuits",
            sql: lf(include_str!("../migrations/040_circuits.sql")),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 50,
            description: "stock",
            sql: lf(include_str!("../migrations/050_stock.sql")),
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = migrations();
    let checksums = migrations.iter().map(|m| (m.version, m.sql.to_string())).collect();
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![tray::MINIMIZED_ARG]),
        ))
        // Ennen sql-pluginia: odottava palautus ja varmuuskopio ennen uusia migraatioita (#27).
        .plugin(backup::init(migrations.len()))
        // Ennen sql-pluginia: vanhan tietokannan tarkisteet LF-rivinvaihtoja vastaaviksi.
        .plugin(migration_repair::init(checksums))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(DB_URL, migrations)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            backup::backup_info,
            backup::backup_target,
            backup::set_backup_dir,
            backup::prune_backups,
            backup::export_backup,
            backup::restore_backup,
            export::write_export,
            tray::set_hide_on_close,
        ])
        .setup(|app| Ok(tray::setup(app)?))
        .on_window_event(tray::on_window_event)
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
