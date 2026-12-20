DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trips WHERE itinerary_columns <> '[]'::jsonb)
       OR EXISTS (SELECT 1 FROM activities WHERE custom_values <> '{}'::jsonb) THEN
        RAISE EXCEPTION 'Cannot roll back saved itinerary custom columns';
    END IF;
END $$;
ALTER TABLE activities DROP COLUMN custom_values;
ALTER TABLE trips DROP COLUMN itinerary_columns;
