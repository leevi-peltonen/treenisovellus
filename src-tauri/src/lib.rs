use tauri_plugin_sql::{Migration, MigrationKind};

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
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(DB_URL, migrations())
                .build(),
        )
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
