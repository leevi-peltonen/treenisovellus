-- Kuntopiirit (#90): ohjatut intervallipiirit omana tyyppinään. Erillään treenisarjoista,
-- jotta piiri ei vaikuta voimaliikkeiden progressioon. Numerot 040– on varattu tälle osalle.

CREATE TABLE IF NOT EXISTS circuit_sessions (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    date          TEXT NOT NULL,              -- YYYY-MM-DD, paikallinen päivä
    performed_at  TEXT NOT NULL,              -- YYYY-MM-DD HH:MM:SS
    level         TEXT NOT NULL,              -- aloittelija | keskitaso | kokenut
    work_sec      INTEGER NOT NULL,           -- työjakson pituus
    rest_sec      INTEGER NOT NULL,           -- lepo asemien välillä
    rounds        INTEGER NOT NULL,           -- suunnitellut kierrokset
    rounds_done   INTEGER NOT NULL,           -- täydet tehdyt kierrokset
    intervals_done INTEGER NOT NULL,          -- tehdyt työjaksot
    duration_sec  INTEGER NOT NULL,           -- aktiivinen aika ilman taukoja
    exercises     TEXT NOT NULL               -- JSON-lista asemien liikkeiden slugeista
);

CREATE INDEX IF NOT EXISTS idx_circuit_sessions_date ON circuit_sessions(date);
