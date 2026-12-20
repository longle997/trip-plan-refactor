CREATE TABLE itinerary_days (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    date date,
    position integer NOT NULL CHECK (position >= 0),
    UNIQUE (trip_id, id),
    UNIQUE (trip_id, position),
    UNIQUE (trip_id, date)
);

INSERT INTO itinerary_days (id, trip_id, date, position)
SELECT gen_random_uuid(), t.id, t.start_date + n, n
  FROM trips t CROSS JOIN LATERAL generate_series(0, t.end_date - t.start_date) AS n;

ALTER TABLE activities ADD COLUMN day_id uuid;
UPDATE activities a SET day_id = d.id FROM itinerary_days d
 WHERE a.trip_id = d.trip_id AND a.day = d.date;
ALTER TABLE activities ALTER COLUMN day_id SET NOT NULL;
ALTER TABLE activities ADD FOREIGN KEY (trip_id, day_id)
    REFERENCES itinerary_days(trip_id, id) ON DELETE CASCADE;
ALTER TABLE activities DROP COLUMN day;
CREATE INDEX activities_by_trip_day_id ON activities (trip_id, day_id);
