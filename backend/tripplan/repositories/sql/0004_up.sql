CREATE TABLE trip_editor_grants (
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    email text NOT NULL CHECK (email = lower(email) AND length(email) BETWEEN 3 AND 254),
    user_id uuid,
    PRIMARY KEY (trip_id, email),
    UNIQUE (trip_id, user_id)
);

CREATE INDEX trip_editor_pending ON trip_editor_grants(email, trip_id) WHERE user_id IS NULL;
CREATE INDEX trip_editor_active ON trip_editor_grants(user_id, trip_id) WHERE user_id IS NOT NULL;
