use tauri_plugin_sql::{Migration, MigrationKind};

mod backup;
mod tray;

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
            version: 5,
            description: "workout_flags",
            sql: include_str!("../migrations/005_workout_flags.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "custom_exercises",
            sql: include_str!("../migrations/006_custom_exercises.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "exercise_feel",
            sql: include_str!("../migrations/007_exercise_feel.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "exercise_prefs",
            sql: include_str!("../migrations/008_exercise_prefs.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "readiness",
            sql: include_str!("../migrations/009_readiness.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "goals",
            sql: include_str!("../migrations/010_goals.sql"),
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
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![tray::MINIMIZED_ARG]),
        ))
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
            tray::set_hide_on_close,
        ])
        .setup(|app| Ok(tray::setup(app)?))
        .on_window_event(tray::on_window_event)
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
