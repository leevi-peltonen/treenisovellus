-- Liikkuvuustestien tulokset (#64): vastaukset JSON-oliona testin tunnisteesta vastaukseen.

CREATE TABLE IF NOT EXISTS mobility_tests (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    date      TEXT NOT NULL,                  -- YYYY-MM-DD
    answers   TEXT NOT NULL                   -- JSON: { "thomas": "reisi-koholla", ... }
);
