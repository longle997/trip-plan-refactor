DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trips WHERE settlement_started) THEN
        RAISE EXCEPTION 'Downgrade would discard settlement history.';
    END IF;
END $$;
ALTER TABLE trips DROP COLUMN settlement_started;
