-- Kotivarasto ja pilvisynkka (#127, #129): varaston tapahtumat ja opitut viivakoodit.
-- Varasto on tapahtumaloki (ks. src/stock/stock.ts), jotta koneen ja puhelimen muutokset
-- voi yhdistää. Numerot 050–059 on varattu tälle osalle.

CREATE TABLE IF NOT EXISTS stock_ops (
    id        TEXT PRIMARY KEY,           -- satunnainen tai johdettu tunniste (sama kaikilla laitteilla)
    at        TEXT NOT NULL,              -- ISO-aikaleima (UTC)
    device    TEXT NOT NULL,              -- kone | puhelin
    food_key  TEXT NOT NULL,              -- Food.key
    grams     REAL NOT NULL,              -- syötävät grammat
    kind      TEXT NOT NULL,              -- osto | koti | syoty | asetus | peru
    ref       TEXT,                       -- peru: peruttava id, syoty: kirjattu ateria, osto: viikko
    ean       TEXT                        -- skannattu viivakoodi
);

CREATE INDEX IF NOT EXISTS stock_ops_at ON stock_ops (at);
CREATE INDEX IF NOT EXISTS stock_ops_ref ON stock_ops (ref);

-- Puhelimessa opitut viivakoodit (EanLink JSONina), jotta ne säilyvät myös koneella.
CREATE TABLE IF NOT EXISTS ean_links (
    ean        TEXT PRIMARY KEY,
    data       TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
