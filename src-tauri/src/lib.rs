use tauri_plugin_sql::{Migration, MigrationKind};

mod backup;

/// Tietokannan nimi. Tiedosto tallentuu sovelluksen datakansioon
/// (Windowsilla %APPDATA%\fi.leevi.treenisovellus\treeni.db).
pub const DB_URL: &str = "sqlite:treeni.db";

fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "init",
            sql: include_str!("../migrations/001_init.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "exercise_slug",
            sql: include_str!("../migrations/002_exercise_slug.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "training",
            sql: include_str!("../migrations/003_training.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "diet",
            sql: include_str!("../migrations/004_diet.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 20,
            description: "stretching",
            sql: include_str!("../migrations/020_stretching.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 21,
            description: "mobility_tests",
            sql: include_str!("../migrations/021_mobility_tests.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = migrations();
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        // Ennen sql-pluginia: odottava palautus ja varmuuskopio ennen uusia migraatioita (#27).
        .plugin(backup::init(migrations.len()))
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
