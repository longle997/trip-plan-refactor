ALTER TABLE trips ADD COLUMN settlement_started boolean NOT NULL DEFAULT FALSE;

UPDATE trips t SET settlement_started = TRUE
WHERE EXISTS (SELECT 1 FROM trip_expenses e WHERE e.trip_id = t.id)
   OR EXISTS (SELECT 1 FROM trip_contributions c WHERE c.trip_id = t.id)
   OR EXISTS (SELECT 1 FROM trip_members m WHERE m.trip_id = t.id AND NOT m.active);
