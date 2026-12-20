ALTER TABLE trip_members ADD COLUMN active boolean NOT NULL DEFAULT TRUE;
ALTER TABLE trip_members ADD CONSTRAINT trip_members_finance_identity UNIQUE (trip_id, id);
ALTER TABLE activities ADD CONSTRAINT trip_activities_finance_identity UNIQUE (trip_id, id);

CREATE TABLE trip_funds (
    trip_id uuid PRIMARY KEY REFERENCES trips (id) ON DELETE CASCADE,
    initial_amount numeric(30, 0) NOT NULL CHECK (initial_amount > 0)
);

CREATE TABLE trip_expenses (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    position bigint GENERATED ALWAYS AS IDENTITY,
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
    amount numeric(30, 0) NOT NULL CHECK (amount > 0),
    date date,
    time text NOT NULL DEFAULT '' CHECK (time = '' OR time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    payer_id uuid NOT NULL,
    split_mode text NOT NULL CHECK (split_mode IN ('all', 'selected')),
    notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
    activity_id uuid,
    UNIQUE (trip_id, id),
    FOREIGN KEY (trip_id, payer_id) REFERENCES trip_members (trip_id, id) DEFERRABLE INITIALLY DEFERRED,
    FOREIGN KEY (trip_id, activity_id) REFERENCES activities (trip_id, id) ON DELETE SET NULL (activity_id)
);
CREATE INDEX trip_expenses_trip_order ON trip_expenses (trip_id, position);
CREATE INDEX trip_expenses_payer ON trip_expenses (trip_id, payer_id);
CREATE INDEX trip_expenses_activity ON trip_expenses (trip_id, activity_id) WHERE activity_id IS NOT NULL;

CREATE TABLE trip_expense_participants (
    trip_id uuid NOT NULL,
    expense_id uuid NOT NULL,
    member_id uuid NOT NULL,
    PRIMARY KEY (trip_id, expense_id, member_id),
    FOREIGN KEY (trip_id, expense_id) REFERENCES trip_expenses (trip_id, id) ON DELETE CASCADE,
    FOREIGN KEY (trip_id, member_id) REFERENCES trip_members (trip_id, id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX trip_expense_participants_member ON trip_expense_participants (trip_id, member_id);

CREATE TABLE trip_contributions (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    position bigint GENERATED ALWAYS AS IDENTITY,
    member_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('initial', 'additional')),
    amount numeric(30, 0) NOT NULL CHECK (amount > 0),
    date date,
    FOREIGN KEY (trip_id, member_id) REFERENCES trip_members (trip_id, id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX trip_contributions_trip_order ON trip_contributions (trip_id, position);
CREATE INDEX trip_contributions_member ON trip_contributions (trip_id, member_id);
