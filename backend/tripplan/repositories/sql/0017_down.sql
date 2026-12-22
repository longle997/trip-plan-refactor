LOCK TABLE trips IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trips WHERE start_date IS NULL OR end_date IS NULL) THEN
        RAISE EXCEPTION 'Cannot roll back trip creation: saved undated trips need nullable dates';
    END IF;
END $$;

ALTER TABLE trips
    DROP CONSTRAINT trips_dates_both_present_or_absent,
    ALTER COLUMN start_date SET NOT NULL,
    ALTER COLUMN end_date SET NOT NULL;
