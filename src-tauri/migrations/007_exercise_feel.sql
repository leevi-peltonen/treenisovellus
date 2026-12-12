-- Tuntuma (#45): miltä liike tuntui treenissä (kevyt | sopiva | raskas).
CREATE TABLE IF NOT EXISTS exercise_feel (
    workout_id  INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id),
    feel        TEXT NOT NULL,
    PRIMARY KEY (workout_id, exercise_id)
);
