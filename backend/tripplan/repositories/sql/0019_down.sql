LOCK TABLE activities IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM activities
        WHERE lat IS NOT NULL OR lng IS NOT NULL OR map_url <> ''
    ) THEN
        RAISE EXCEPTION 'Cannot roll back: this would discard saved activity pins.';
    END IF;
END $$;
ALTER TABLE activities DROP CONSTRAINT activities_pin_check;
ALTER TABLE activities DROP COLUMN map_url;
ALTER TABLE activities DROP COLUMN lng;
ALTER TABLE activities DROP COLUMN lat;
