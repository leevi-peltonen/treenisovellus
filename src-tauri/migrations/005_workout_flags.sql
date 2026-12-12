-- Älykkäämpi treeni: treenin tyyppi progressiota varten
-- Kevennysviikon treenit (#39) eivät vaikuta progressioon: seuraava viikko jatkuu niitä edeltäneistä painoista.
ALTER TABLE workouts ADD COLUMN deload INTEGER NOT NULL DEFAULT 0;
-- Aikabudjetilla lyhennetty treeni (#42): puuttuvat sarjat eivät estä painon nousua.
ALTER TABLE workouts ADD COLUMN shortened INTEGER NOT NULL DEFAULT 0;
