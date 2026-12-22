-- Extend the existing protected photo store without changing workbook import.
ALTER TABLE trip_workbook_attachments
    DROP CONSTRAINT trip_workbook_attachments_sheet_check,
    DROP CONSTRAINT trip_workbook_attachments_check,
    ADD CONSTRAINT trip_workbook_attachments_sheet_check CHECK (sheet IN ('hotels', 'foodPlaces', 'expenses', 'checkIns')),
    ADD CONSTRAINT trip_workbook_attachments_check CHECK (
    (sheet = 'expenses' AND expense_id IS NOT NULL AND entry_id IS NULL AND entry_kind IS NULL)
    OR
    (sheet IN ('hotels', 'foodPlaces', 'checkIns') AND expense_id IS NULL AND entry_id IS NOT NULL
     AND entry_kind IS NOT NULL
     AND entry_kind = CASE WHEN sheet = 'hotels' THEN 'lodging'
                           WHEN sheet = 'foodPlaces' THEN 'food'
                           ELSE 'check-in' END)
);
