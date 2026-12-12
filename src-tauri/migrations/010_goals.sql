-- Tavoitteet (#49): liikkeelle paino × toistot, toistot tai aika (s).
-- target_value = kg (paino) tai toistot/sekunnit; target_reps vain painotavoitteessa.
CREATE TABLE IF NOT EXISTS goals (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    exercise_id   INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
    kind          TEXT NOT NULL,
    target_value  REAL NOT NULL,
    target_reps   INTEGER,
    deadline      TEXT,
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    achieved_at   TEXT
);
