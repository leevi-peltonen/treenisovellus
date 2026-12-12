-- Päivän vire (#47): uni ja energia asteikolla 1–3 ennen treeniä (tyhjä = ei kysytty).
ALTER TABLE workouts ADD COLUMN sleep INTEGER;
ALTER TABLE workouts ADD COLUMN energy INTEGER;
