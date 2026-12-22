LOCK TABLE trip_workbook_attachments IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM trip_workbook_attachments WHERE sheet = 'checkIns') THEN
        RAISE EXCEPTION 'Cannot roll back: this would discard saved check-in photos.';
    END IF;
END
$$;
ALTER TABLE trip_workbook_attachments
    DROP CONSTRAINT trip_workbook_attachments_sheet_check,
    DROP CONSTRAINT trip_workbook_attachments_check,
    ADD CONSTRAINT trip_workbook_attachments_sheet_check CHECK (sheet IN ('hotels', 'foodPlaces', 'expenses')),
    ADD CONSTRAINT trip_workbook_attachments_check CHECK (
    (sheet = 'expenses' AND expense_id IS NOT NULL AND entry_id IS NULL AND entry_kind IS NULL)
    OR
    (sheet IN ('hotels', 'foodPlaces') AND expense_id IS NULL AND entry_id IS NOT NULL
     AND entry_kind IS NOT NULL
     AND entry_kind = CASE WHEN sheet = 'hotels' THEN 'lodging' ELSE 'food' END)
);
