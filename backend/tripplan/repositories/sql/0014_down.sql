-- Prevent a workbook import from inserting between the guard and the drop.
LOCK TABLE trip_workbook_attachments IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trip_workbook_attachments) THEN
        RAISE EXCEPTION 'Downgrade would discard saved workbook attachments.';
    END IF;
END $$;
DROP TABLE trip_workbook_attachments;
ALTER TABLE trip_section_entries DROP CONSTRAINT trip_section_entries_attachment_identity;
