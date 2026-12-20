CREATE TABLE trip_custom_sections (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    position bigint GENERATED ALWAYS AS IDENTITY,
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
    columns jsonb NOT NULL CHECK (jsonb_typeof(columns) = 'array' AND jsonb_array_length(columns) <= 12),
    UNIQUE (trip_id, id)
);
CREATE INDEX trip_custom_sections_trip_order ON trip_custom_sections (trip_id, position);

CREATE TABLE trip_section_entries (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    position bigint GENERATED ALWAYS AS IDENTITY,
    kind text NOT NULL CHECK (kind IN ('lodging', 'ride', 'rental', 'check-in', 'food', 'custom')),
    section_id uuid,
    values_json jsonb NOT NULL CHECK (jsonb_typeof(values_json) = 'object'),
    CHECK ((kind = 'custom') = (section_id IS NOT NULL)),
    FOREIGN KEY (trip_id, section_id) REFERENCES trip_custom_sections (trip_id, id) ON DELETE CASCADE
);
CREATE INDEX trip_section_entries_trip_order ON trip_section_entries (trip_id, position);
CREATE INDEX trip_section_entries_custom_section ON trip_section_entries (trip_id, section_id);

CREATE TABLE trip_builtin_columns (
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('lodging', 'ride', 'rental')),
    columns jsonb NOT NULL CHECK (
        jsonb_typeof(columns) = 'array' AND jsonb_array_length(columns) BETWEEN 1 AND 12
    ),
    PRIMARY KEY (trip_id, kind)
);
