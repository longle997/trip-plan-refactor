LOCK TABLE trip_editor_grants IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trip_editor_grants WHERE roster_member_id IS NOT NULL OR create_roster_member) THEN
        RAISE EXCEPTION 'Cannot roll back: this would discard editor roster links or pending roster requests.';
    END IF;
END
$$;
ALTER TABLE trip_editor_grants
    DROP COLUMN roster_member_id,
    DROP COLUMN create_roster_member;
