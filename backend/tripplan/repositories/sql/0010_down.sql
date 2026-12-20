DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trip_section_entries)
       OR EXISTS (SELECT 1 FROM trip_custom_sections)
       OR EXISTS (SELECT 1 FROM trip_builtin_columns)
       OR EXISTS (
          SELECT 1 FROM trips AS t
          JOIN LATERAL jsonb_array_elements(t.workspace_sections) AS item ON TRUE
          WHERE item->>'id' NOT IN ('itinerary', 'members')
       ) THEN
        RAISE EXCEPTION 'Downgrade would discard saved workspace sections, entries, or navigation.';
    END IF;
END $$;
DROP TABLE trip_builtin_columns;
DROP TABLE trip_section_entries;
DROP TABLE trip_custom_sections;
