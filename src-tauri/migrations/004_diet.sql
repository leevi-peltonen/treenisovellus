-- Askel 4: ruokavalio. Kalorilaskurin profiili, ateriapäiväkirja elintarvikkeista,
-- omat elintarvikkeet, ateriasuunnitelman vaihdot ja painonseuranta.

-- profile-taulussa on jo sex, birth_year, height_cm, weight_kg, activity (kerroin) ja goal.
-- goal: pudotus | yllapito | massa
ALTER TABLE profile ADD COLUMN diet_style TEXT;          -- kaikkiruokainen | kasvis
ALTER TABLE profile ADD COLUMN meals_per_day INTEGER;    -- 3–5, NULL = pohjan oletus
ALTER TABLE profile ADD COLUMN protein_per_kg REAL;      -- NULL = pohjan oletus
ALTER TABLE profile ADD COLUMN fat_pct REAL;             -- NULL = pohjan oletus
ALTER TABLE profile ADD COLUMN kcal_adjust INTEGER NOT NULL DEFAULT 0; -- painotrendin perusteella tehty korjaus
ALTER TABLE profile ADD COLUMN kcal_adjusted_on TEXT;    -- YYYY-MM-DD, viimeisin korjaus

-- Ateriapäiväkirja: yksi rivi = yksi syöty ruoka. Ravintoarvot tallennetaan riville,
-- jotta kirjaus ei muutu, vaikka elintarvikkeen tiedot myöhemmin muuttuisivat.
ALTER TABLE meals ADD COLUMN slot TEXT;        -- aamupala | lounas | valipala | paivallinen | iltapala
ALTER TABLE meals ADD COLUMN food_key TEXT;    -- elintarvike (sisäänrakennettu avain tai "oma:ID"), NULL = vapaa kirjaus
ALTER TABLE meals ADD COLUMN grams REAL;
ALTER TABLE meals ADD COLUMN plan_meal TEXT;   -- ateriasuunnitelman ateria, josta kirjaus tehtiin
ALTER TABLE meals ADD COLUMN created_at TEXT;
CREATE INDEX IF NOT EXISTS idx_meals_eaten_on ON meals(eaten_on);

-- Käyttäjän omat elintarvikkeet. Sisäänrakennetut ovat koodissa (src/diet/foods.ts).
CREATE TABLE IF NOT EXISTS foods (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT NOT NULL,
    kcal         REAL NOT NULL,  -- per 100 g
    protein_g    REAL NOT NULL,
    carbs_g      REAL NOT NULL,
    fat_g        REAL NOT NULL,
    portion_g    REAL,
    portion_name TEXT,
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Käyttäjän vaihtamat ateriat suunnitelmassa (muuten suunnitelma lasketaan päivämäärästä).
CREATE TABLE IF NOT EXISTS meal_plan_choices (
    plan_date TEXT NOT NULL,
    slot      TEXT NOT NULL,
    meal_key  TEXT NOT NULL,
    PRIMARY KEY (plan_date, slot)
);

CREATE TABLE IF NOT EXISTS body_weights (
    measured_on TEXT PRIMARY KEY, -- YYYY-MM-DD
    weight_kg   REAL NOT NULL
);
