ALTER TABLE trips
    ALTER COLUMN start_date DROP NOT NULL,
    ALTER COLUMN end_date DROP NOT NULL,
    ADD CONSTRAINT trips_dates_both_present_or_absent
        CHECK ((start_date IS NULL) = (end_date IS NULL));
