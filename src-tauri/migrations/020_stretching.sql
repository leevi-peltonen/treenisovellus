-- Venyttely: tehdyt venyttelykerrat (#63). Numerot 020–029 on varattu venyttelylle.

CREATE TABLE IF NOT EXISTS stretch_sessions (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    date          TEXT NOT NULL,              -- YYYY-MM-DD, paikallinen päivä
    performed_at  TEXT NOT NULL,              -- YYYY-MM-DD HH:MM:SS
    routine_type  TEXT NOT NULL,              -- taukojumppa | lantion-asento | treenin-jalkeen | lammittely | iltavenyttely | yksittainen
    duration_sec  INTEGER NOT NULL,
    stretches     TEXT NOT NULL               -- JSON-lista tehtyjen venytysten slugeista
);

CREATE INDEX IF NOT EXISTS idx_stretch_sessions_date ON stretch_sessions(date);
