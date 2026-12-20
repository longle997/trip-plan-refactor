DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trip_expenses)
       OR EXISTS (SELECT 1 FROM trip_funds)
       OR EXISTS (SELECT 1 FROM trip_contributions)
       OR EXISTS (SELECT 1 FROM trip_members WHERE NOT active)
       OR EXISTS (
          SELECT 1 FROM trips t
          JOIN LATERAL jsonb_array_elements(t.workspace_sections) AS section ON TRUE
          WHERE section->>'id' = 'expenses'
       ) THEN
        RAISE EXCEPTION 'Downgrade would discard saved finance, historical members, or expense navigation.';
    END IF;
END $$;
DROP TABLE trip_contributions;
DROP TABLE trip_expense_participants;
DROP TABLE trip_expenses;
DROP TABLE trip_funds;
ALTER TABLE activities DROP CONSTRAINT trip_activities_finance_identity;
ALTER TABLE trip_members DROP CONSTRAINT trip_members_finance_identity, DROP COLUMN active;
