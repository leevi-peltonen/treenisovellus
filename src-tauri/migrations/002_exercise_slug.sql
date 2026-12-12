-- Liikkeet synkronoidaan sovelluksen liikepankista (src/data/exercises.ts) slugin perusteella.
ALTER TABLE exercises ADD COLUMN slug TEXT;
ALTER TABLE exercises ADD COLUMN muscles TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_exercises_slug ON exercises(slug);
