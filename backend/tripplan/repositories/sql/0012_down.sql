DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trip_polls)
       OR EXISTS (
          SELECT 1 FROM trips AS trip
          JOIN LATERAL jsonb_array_elements(trip.workspace_sections) AS section ON TRUE
          WHERE section->>'id' = 'polls'
       ) THEN
        RAISE EXCEPTION 'Downgrade would discard saved polls, ballots, or poll navigation.';
    END IF;
END $$;
DROP TABLE trip_poll_members;
DROP TABLE trip_poll_options;
DROP TABLE trip_polls;
