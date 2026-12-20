CREATE TABLE trip_members (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    position bigint GENERATED ALWAYS AS IDENTITY,
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
    phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 40)
);
CREATE INDEX trip_members_trip_order ON trip_members (trip_id, position);

ALTER TABLE trips ADD COLUMN workspace_sections jsonb;
