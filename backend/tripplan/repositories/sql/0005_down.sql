-- A legacy range cannot represent undated, removed, reordered, or added dates.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM trips t
        LEFT JOIN itinerary_days d ON d.trip_id = t.id
        GROUP BY t.id
        HAVING count(d.id) <> t.end_date - t.start_date + 1
            OR bool_or(d.date IS DISTINCT FROM t.start_date + d.position)
            OR bool_or(d.position > t.end_date - t.start_date)
    ) THEN
        RAISE EXCEPTION 'Cannot roll back itinerary days: saved day settings are not representable by a date range';
    END IF;
END $$;

ALTER TABLE activities ADD COLUMN day date;
UPDATE activities a SET day = d.date FROM itinerary_days d
 WHERE a.trip_id = d.trip_id AND a.day_id = d.id;
ALTER TABLE activities ALTER COLUMN day SET NOT NULL;
ALTER TABLE activities DROP COLUMN day_id;
CREATE INDEX activities_by_trip_day ON activities (trip_id, day);
DROP TABLE itinerary_days;
