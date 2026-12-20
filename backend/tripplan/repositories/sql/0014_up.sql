ALTER TABLE trip_section_entries
    ADD CONSTRAINT trip_section_entries_attachment_identity UNIQUE (trip_id, id, kind);

CREATE TABLE trip_workbook_attachments (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    position bigint GENERATED ALWAYS AS IDENTITY,
    sheet text NOT NULL CHECK (sheet IN ('hotels', 'foodPlaces', 'expenses')),
    entry_id uuid,
    entry_kind text,
    expense_id uuid,
    mime_type text NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg')),
    data bytea NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 4500000),
    CHECK (
        (sheet = 'expenses' AND expense_id IS NOT NULL AND entry_id IS NULL AND entry_kind IS NULL)
        OR
        (sheet IN ('hotels', 'foodPlaces') AND expense_id IS NULL AND entry_id IS NOT NULL
         AND entry_kind IS NOT NULL
         AND entry_kind = CASE WHEN sheet = 'hotels' THEN 'lodging' ELSE 'food' END)
    ),
    FOREIGN KEY (trip_id, entry_id, entry_kind) REFERENCES trip_section_entries (trip_id, id, kind) ON DELETE CASCADE,
    FOREIGN KEY (trip_id, expense_id) REFERENCES trip_expenses (trip_id, id) ON DELETE CASCADE
);

CREATE INDEX trip_workbook_attachments_trip_order ON trip_workbook_attachments (trip_id, position);
CREATE INDEX trip_workbook_attachments_entry ON trip_workbook_attachments (trip_id, entry_id, entry_kind)
    WHERE entry_id IS NOT NULL;
CREATE UNIQUE INDEX trip_workbook_attachments_one_receipt ON trip_workbook_attachments (trip_id, expense_id)
    WHERE expense_id IS NOT NULL;
