"""Bind workbook images to rows inside the existing trip transaction."""
from collections.abc import Mapping, Sequence
from hmac import compare_digest
from uuid import UUID, uuid4

from psycopg import Connection
from psycopg.rows import DictRow

from ..models.attachments import MAX_IMPORT_ATTACHMENTS, AttachmentError, AttachmentMetadata, InvalidManualPhoto, PreparedAttachment, PreparedImage
from .collaboration import AccessDenied, role_for
from .database import PostgresDatabase


def write_workbook_attachments(
    conn: Connection[DictRow], trip_id: UUID, attachments: Sequence[PreparedAttachment],
    targets: Mapping[tuple[str, int], UUID],
) -> None:
    records = []
    for item in attachments:
        target = targets.get((item.sheet, item.row))
        if target is None:
            raise AttachmentError(item.sheet, item.row, "The image has no imported data row.", code="attachment_target")
        entry_kind = {"hotels": "lodging", "foodPlaces": "food"}.get(item.sheet)
        records.append((uuid4(), trip_id, item.sheet, target if entry_kind else None, entry_kind,
                        None if entry_kind else target, item.mime_type, item.data))
    if records:
        with conn.cursor() as cur:
            cur.executemany(
                """INSERT INTO trip_workbook_attachments
                   (id, trip_id, sheet, entry_id, entry_kind, expense_id, mime_type, data)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s)""", records,
            )


def write_expense_receipt(conn: Connection[DictRow], trip: UUID, expense: UUID, image: PreparedImage) -> None:
    conn.execute(
        """INSERT INTO trip_workbook_attachments (id, trip_id, sheet, expense_id, mime_type, data)
           VALUES (%s, %s, 'expenses', %s, %s, %s)
           ON CONFLICT (trip_id, expense_id) WHERE expense_id IS NOT NULL DO UPDATE
              SET id = EXCLUDED.id, mime_type = EXCLUDED.mime_type, data = EXCLUDED.data""",
        (uuid4(), trip, expense, image.mime_type, image.data),
    )


def append_section_photo(conn: Connection[DictRow], trip: UUID, entry: UUID, kind: str, image: PreparedImage) -> None:
    sheet = {"lodging": "hotels", "food": "foodPlaces", "check-in": "checkIns"}.get(kind)
    if sheet is None:
        raise InvalidManualPhoto("This entry does not support photos.")
    count = conn.execute(
        "SELECT count(*) AS total FROM trip_workbook_attachments WHERE trip_id = %s AND entry_id = %s",
        (trip, entry),
    ).fetchone()
    if count is not None and count["total"] >= MAX_IMPORT_ATTACHMENTS:
        raise InvalidManualPhoto("This entry already has the maximum number of photos.")
    conn.execute(
        """INSERT INTO trip_workbook_attachments (id, trip_id, sheet, entry_id, entry_kind, mime_type, data)
           VALUES (%s, %s, %s, %s, %s, %s, %s)""",
        (uuid4(), trip, sheet, entry, kind, image.mime_type, image.data),
    )


def delete_section_photo(conn: Connection[DictRow], trip: UUID, attachment: UUID) -> bool:
    row = conn.execute(
        "SELECT expense_id FROM trip_workbook_attachments WHERE trip_id = %s AND id = %s",
        (trip, attachment),
    ).fetchone()
    if row is None:
        return False
    if row["expense_id"] is not None:
        raise InvalidManualPhoto("Expense receipts cannot be deleted from the photo viewer.")
    return conn.execute(
        "DELETE FROM trip_workbook_attachments WHERE trip_id = %s AND id = %s AND entry_id IS NOT NULL",
        (trip, attachment),
    ).rowcount == 1


class AttachmentRepository:
    def __init__(self, db: PostgresDatabase):
        self.db = db

    @staticmethod
    def _require_access(conn: Connection[DictRow], trip_id: UUID, actor: UUID | None, digest: str | None) -> None:
        if role_for(conn, trip_id, actor) is not None:
            return
        if digest is not None:
            row = conn.execute(
                """SELECT s.digest FROM share_links s JOIN trips t ON s.trip_id = t.id
                     WHERE t.id = %s AND t.owner_id IS NOT NULL""", (trip_id,),
            ).fetchone()
            if row is not None and compare_digest(row["digest"], digest):
                return
        raise AccessDenied

    def listing(self, trip_id: UUID, actor: UUID | None, digest: str | None) -> list[AttachmentMetadata]:
        with self.db.connect(snapshot=True) as conn:
            self._require_access(conn, trip_id, actor, digest)
            rows = conn.execute(
                """SELECT id, entry_id AS "entryId", expense_id AS "expenseId", sheet,
                          mime_type AS "mimeType", octet_length(data) AS "sizeBytes"
                     FROM trip_workbook_attachments WHERE trip_id = %s ORDER BY position""", (trip_id,),
            ).fetchall()
            return [AttachmentMetadata.model_validate(row) for row in rows]

    def read(self, trip_id: UUID, attachment_id: UUID, actor: UUID | None, digest: str | None) -> tuple[str, bytes]:
        with self.db.connect(snapshot=True) as conn:
            self._require_access(conn, trip_id, actor, digest)
            row = conn.execute(
                "SELECT mime_type, data FROM trip_workbook_attachments WHERE trip_id = %s AND id = %s",
                (trip_id, attachment_id),
            ).fetchone()
            if row is None:
                raise AccessDenied
            return row["mime_type"], row["data"]
