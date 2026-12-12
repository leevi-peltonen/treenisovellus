-- Vältettävät liikkeet (#46): sattuu | en-tykkaa. Generaattori jättää ne pois uusista ohjelmista.
CREATE TABLE IF NOT EXISTS exercise_prefs (
    exercise_id INTEGER PRIMARY KEY REFERENCES exercises(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
