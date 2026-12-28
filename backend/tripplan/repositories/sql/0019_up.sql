ALTER TABLE activities
    ADD COLUMN lat double precision,
    ADD COLUMN lng double precision,
    ADD COLUMN map_url text NOT NULL DEFAULT '';

ALTER TABLE activities
    ADD CONSTRAINT activities_pin_check CHECK (
        (lat IS NULL AND lng IS NULL)
        OR (lat IS NOT NULL AND lng IS NOT NULL AND lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180)
    );
