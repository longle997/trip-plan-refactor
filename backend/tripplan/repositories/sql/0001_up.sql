CREATE TABLE trips (
    id uuid PRIMARY KEY,
    title text NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL CHECK (end_date - start_date BETWEEN 0 AND 365)
);

CREATE TABLE activities (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    day date NOT NULL,
    title text NOT NULL,
    time text NOT NULL CHECK (time = '' OR time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    location text NOT NULL,
    notes text NOT NULL,
    position bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX activities_by_trip_day ON activities (trip_id, day);

CREATE TABLE share_links (
    trip_id uuid PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
    digest text NOT NULL
);

CREATE TABLE local_sessions (
    digest text PRIMARY KEY,
    expires_at bigint NOT NULL
);

CREATE INDEX local_sessions_by_expiry ON local_sessions (expires_at);
