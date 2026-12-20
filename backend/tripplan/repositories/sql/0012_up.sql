CREATE TABLE trip_polls (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    position bigint GENERATED ALWAYS AS IDENTITY,
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
    category text NOT NULL CHECK (category IN ('activity', 'hotel', 'transit', 'rentalVehicles')),
    completed boolean NOT NULL DEFAULT FALSE,
    options_locked boolean NOT NULL DEFAULT FALSE
);
CREATE INDEX trip_polls_order ON trip_polls (trip_id, position);

CREATE TABLE trip_poll_options (
    poll_id uuid NOT NULL REFERENCES trip_polls (id) ON DELETE CASCADE,
    id uuid NOT NULL,
    position integer NOT NULL CHECK (position >= 0 AND position < 100),
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
    PRIMARY KEY (poll_id, id),
    UNIQUE (poll_id, position)
);

CREATE TABLE trip_poll_members (
    id uuid PRIMARY KEY,
    poll_id uuid NOT NULL REFERENCES trip_polls (id) ON DELETE CASCADE,
    position bigint GENERATED ALWAYS AS IDENTITY,
    account_id uuid NOT NULL,
    role text NOT NULL CHECK (role IN ('owner', 'editor')),
    option_id uuid,
    UNIQUE (poll_id, account_id),
    FOREIGN KEY (poll_id, option_id) REFERENCES trip_poll_options (poll_id, id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX trip_poll_members_options ON trip_poll_members (poll_id, option_id);
