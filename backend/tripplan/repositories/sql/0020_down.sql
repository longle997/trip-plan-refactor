LOCK TABLE trip_builtin_columns, trip_expenses, trips IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trip_builtin_columns WHERE kind = 'expense') THEN
        RAISE EXCEPTION 'Cannot roll back: this would discard saved expense columns.';
    END IF;
    IF EXISTS (SELECT 1 FROM trip_expenses WHERE values_json <> '{}'::jsonb) THEN
        RAISE EXCEPTION 'Cannot roll back: this would discard saved expense column values.';
    END IF;
    IF EXISTS (SELECT 1 FROM trips WHERE time_zone IS NOT NULL) THEN
        RAISE EXCEPTION 'Cannot roll back: this would discard saved trip time zones.';
    END IF;
END $$;

ALTER TABLE trip_builtin_columns DROP CONSTRAINT trip_builtin_columns_kind_check;
ALTER TABLE trip_builtin_columns ADD CONSTRAINT trip_builtin_columns_kind_check
    CHECK (kind IN ('lodging', 'ride', 'rental'));

ALTER TABLE trip_expenses DROP CONSTRAINT trip_expenses_values_object;
ALTER TABLE trip_expenses DROP COLUMN values_json;

ALTER TABLE trips DROP CONSTRAINT trips_time_zone_length;
ALTER TABLE trips DROP COLUMN time_zone;
