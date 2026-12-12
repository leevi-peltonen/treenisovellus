-- Askel 3: automaattisesti luodut treeniohjelmat, aikataulu ja treenikirjaus

-- Ohjelman asetukset, joilla generaattori loi sen
ALTER TABLE programs ADD COLUMN level TEXT;            -- aloittelija | keskitaso | kokenut
ALTER TABLE programs ADD COLUMN goal TEXT;             -- lihasmassa | voima | yleiskunto
ALTER TABLE programs ADD COLUMN equipment TEXT;        -- JSON-lista välineistä
ALTER TABLE programs ADD COLUMN weekdays TEXT NOT NULL DEFAULT '1,3,5'; -- ISO-viikonpäivät, 1 = maanantai
ALTER TABLE programs ADD COLUMN is_active INTEGER NOT NULL DEFAULT 0;
ALTER TABLE programs ADD COLUMN start_date TEXT;       -- YYYY-MM-DD, jakson alku
ALTER TABLE programs ADD COLUMN block_weeks INTEGER NOT NULL DEFAULT 8;
ALTER TABLE programs ADD COLUMN variation INTEGER NOT NULL DEFAULT 0;

-- Toistoalue: reps = alaraja, reps_max = yläraja. Aikaliikkeissä sekunteja.
ALTER TABLE program_exercises ADD COLUMN reps_max INTEGER;
ALTER TABLE program_exercises ADD COLUMN rest_sec INTEGER NOT NULL DEFAULT 90;

ALTER TABLE workouts ADD COLUMN program_id INTEGER REFERENCES programs(id) ON DELETE SET NULL;
ALTER TABLE workouts ADD COLUMN day_name TEXT;
ALTER TABLE workouts ADD COLUMN duration_sec INTEGER;

CREATE INDEX IF NOT EXISTS idx_workouts_performed ON workouts(performed_at);
CREATE INDEX IF NOT EXISTS idx_workout_sets_exercise ON workout_sets(exercise_id);

CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
