DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM activities WHERE day_part IS NOT NULL) THEN
        RAISE EXCEPTION 'Cannot roll back saved day parts';
    END IF;
END $$;
ALTER TABLE activities DROP COLUMN day_part;
