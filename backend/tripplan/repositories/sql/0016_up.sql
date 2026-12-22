ALTER TABLE trip_editor_grants
    ADD COLUMN roster_member_id uuid,
    ADD COLUMN create_roster_member boolean NOT NULL DEFAULT FALSE,
    ADD CONSTRAINT trip_editor_grants_roster_identity
        FOREIGN KEY (trip_id, roster_member_id) REFERENCES trip_members (trip_id, id)
        DEFERRABLE INITIALLY DEFERRED,
    ADD CONSTRAINT trip_editor_grants_roster_unique UNIQUE (trip_id, roster_member_id),
    ADD CONSTRAINT trip_editor_grants_roster_choice CHECK (roster_member_id IS NULL OR NOT create_roster_member);
