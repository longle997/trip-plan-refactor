DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trip_members) OR
       EXISTS (SELECT 1 FROM trips WHERE workspace_sections IS NOT NULL) THEN
        RAISE EXCEPTION 'Downgrade would discard member or navigation data';
    END IF;
END $$;

ALTER TABLE trips DROP COLUMN workspace_sections;
DROP TABLE trip_members;
