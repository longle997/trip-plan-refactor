ALTER TABLE trips ADD COLUMN owner_id uuid;
CREATE INDEX trips_owner_list ON trips(owner_id, start_date DESC, title, id);

DELETE FROM local_sessions;
