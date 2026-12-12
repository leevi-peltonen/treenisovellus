-- Treenisovellus: alkuperäinen tietokantaskeema

-- Liikepankki
CREATE TABLE IF NOT EXISTS exercises (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL UNIQUE,
    muscle_group  TEXT NOT NULL,
    equipment     TEXT,
    instructions  TEXT,
    animation_key TEXT -- viittaus 3D-animaatioon (askel 2)
);

-- Treeniohjelmat
CREATE TABLE IF NOT EXISTS programs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS program_days (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    position   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS program_exercises (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    day_id      INTEGER NOT NULL REFERENCES program_days(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id),
    sets        INTEGER NOT NULL DEFAULT 3,
    reps        INTEGER NOT NULL DEFAULT 10,
    weight_kg   REAL,
    position    INTEGER NOT NULL DEFAULT 0
);

-- Treenikirjaus
CREATE TABLE IF NOT EXISTS workouts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    day_id       INTEGER REFERENCES program_days(id) ON DELETE SET NULL,
    performed_at TEXT NOT NULL DEFAULT (datetime('now')),
    notes        TEXT
);

CREATE TABLE IF NOT EXISTS workout_sets (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    workout_id  INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id),
    set_number  INTEGER NOT NULL,
    reps        INTEGER NOT NULL,
    weight_kg   REAL
);

-- Ruokavalio
CREATE TABLE IF NOT EXISTS profile (
    id        INTEGER PRIMARY KEY CHECK (id = 1),
    sex       TEXT,
    birth_year INTEGER,
    height_cm REAL,
    weight_kg REAL,
    activity  REAL,
    goal      TEXT
);

CREATE TABLE IF NOT EXISTS meals (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    eaten_on  TEXT NOT NULL DEFAULT (date('now')),
    name      TEXT NOT NULL,
    kcal      REAL NOT NULL DEFAULT 0,
    protein_g REAL NOT NULL DEFAULT 0,
    carbs_g   REAL NOT NULL DEFAULT 0,
    fat_g     REAL NOT NULL DEFAULT 0
);
