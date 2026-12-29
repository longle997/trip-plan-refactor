ALTER TABLE trip_builtin_columns DROP CONSTRAINT trip_builtin_columns_kind_check;
ALTER TABLE trip_builtin_columns ADD CONSTRAINT trip_builtin_columns_kind_check
    CHECK (kind IN ('lodging', 'ride', 'rental', 'expense'));

ALTER TABLE trip_expenses
    ADD COLUMN values_json jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE trip_expenses
    ADD CONSTRAINT trip_expenses_values_object CHECK (jsonb_typeof(values_json) = 'object');

ALTER TABLE trips
    ADD COLUMN time_zone text;
ALTER TABLE trips
    ADD CONSTRAINT trips_time_zone_length CHECK (time_zone IS NULL OR char_length(time_zone) BETWEEN 1 AND 64);
