"""Apply normalized workbook worksheets inside an authorized trip transaction."""
from collections import defaultdict
from datetime import date
from typing import Literal
from unicodedata import normalize
from uuid import UUID, uuid4

from psycopg import Connection
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from ..models.finance import ExpenseEdit
from ..models.navigation import Member
from ..models.workbook import EntryValues, WorkbookActivity, WorkbookExpense, WorkbookImport, WorkbookRow
from ..models.workspace import EntryKind
from ..models.workspace_values import InvalidWorkspace, builtin_values
from .finance import write_expense
from .navigation import insert_member, remove_member


WorkbookTargets = dict[tuple[str, int], UUID]
WorkbookErrorCode = Literal[
    "payer_unknown", "payer_ambiguous", "settlement_members", "settlement_expenses",
    "duplicate_date", "day_mismatch", "day_limit", "invalid_entry",
    "attachment_invalid", "attachment_limit", "attachment_target", "attachment_duplicate_receipt",
]


class WorkbookImportError(Exception):
    def __init__(
        self, sheet: str, row: int | None, message: str, *, code: WorkbookErrorCode = "invalid_entry",
    ):
        super().__init__(message)
        self.sheet = sheet
        self.row = row
        self.code = code


def _write_days(
    conn: Connection[DictRow], trip: UUID, rows: list[WorkbookRow[WorkbookActivity]], replace: bool,
) -> None:
    if not replace and not rows:
        return
    stored = [] if replace else conn.execute(
        "SELECT date, position FROM itinerary_days WHERE trip_id = %s", (trip,),
    ).fetchall()
    day_count = max((item.data.day for item in rows), default=1)
    if len(stored) + day_count > 366:
        raise WorkbookImportError("activities", None, "The trip cannot have more than 366 days.", code="day_limit")
    next_position = max((item["position"] for item in stored), default=-1) + 1
    day_dates: dict[int, date] = {}
    existing_dates = {item["date"] for item in stored if item["date"] is not None}
    used_dates: dict[date, int] = {}
    for item in rows:
        day, value = item.data.day, item.data.date
        if value is None:
            continue
        if day in day_dates and day_dates[day] != value:
            raise WorkbookImportError("activities", item.row, "Rows for the same day prescribe different dates.", code="day_mismatch")
        if value in existing_dates or value in used_dates and used_dates[value] != day:
            raise WorkbookImportError("activities", item.row, "That date already belongs to another trip day.", code="duplicate_date")
        day_dates[day] = value
        used_dates[value] = day

    if replace:
        # The activities FK cascades; linked expenses survive with a null activity ID.
        conn.execute("DELETE FROM itinerary_days WHERE trip_id = %s", (trip,))
    days = {index: uuid4() for index in range(1, day_count + 1)}
    with conn.cursor() as cursor:
        cursor.executemany(
            "INSERT INTO itinerary_days (id, trip_id, date, position) VALUES (%s, %s, %s, %s)",
            [(identity, trip, day_dates.get(index), next_position + index - 1)
             for index, identity in days.items()],
        )
        if rows:
            cursor.executemany(
                """INSERT INTO activities (id, trip_id, day_id, title, time, location, notes, day_part)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
                [(uuid4(), trip, days[item.data.day], item.data.title, item.data.time,
                  item.data.location, item.data.notes, item.data.day_part) for item in rows],
            )


def _apply_people(
    conn: Connection[DictRow], trip: UUID, rows: list[WorkbookRow], replace: bool,
) -> None:
    if replace:
        current = conn.execute(
            "SELECT id FROM trip_members WHERE trip_id = %s AND active", (trip,),
        ).fetchall()
        for member in current:
            remove_member(conn, trip, member["id"])
    for item in rows:
        insert_member(conn, trip, Member(id=uuid4(), **item.data.model_dump()))


def _payer_key(name: str) -> str:
    return " ".join(normalize("NFC", name).casefold().split())


def _apply_expenses(
    conn: Connection[DictRow], trip: UUID, rows: list[WorkbookRow[WorkbookExpense]], revision: int,
) -> dict[int, UUID]:
    if not rows:
        return {}
    targets: dict[int, UUID] = {}
    named: dict[str, list[UUID]] = defaultdict(list)
    for member in conn.execute(
        "SELECT id, name FROM trip_members WHERE trip_id = %s AND active", (trip,),
    ).fetchall():
        named[_payer_key(member["name"])].append(member["id"])
    for item in rows:
        expense = item.data
        matches = named.get(_payer_key(expense.payer_name), [])
        if len(matches) != 1:
            message = "The payer matches more than one active trip member." if matches else "The payer is not an active trip member."
            raise WorkbookImportError(
                "expenses", item.row, message, code="payer_ambiguous" if matches else "payer_unknown",
            )
        targets[item.row] = uuid4()
        # Import seeds the ledger; a manual expense or contribution starts settlement.
        write_expense(conn, trip, targets[item.row], ExpenseEdit(
            title=expense.title, amount=expense.amount, date=expense.date.isoformat() if expense.date else None,
            time=expense.time, payerId=matches[0], splitMode="all", participantIds=[], notes=expense.notes,
            expectedRevision=revision,
        ), edit=False)
    return targets


def _apply_entries(
    conn: Connection[DictRow], trip: UUID, key: str, kind: EntryKind,
    rows: list[WorkbookRow[EntryValues]], replace: bool,
) -> dict[int, UUID]:
    entries = []
    targets = {}
    for item in rows:
        try:
            targets[item.row] = uuid4()
            entries.append((targets[item.row], trip, kind, Jsonb(builtin_values(kind, item.data))))
        except InvalidWorkspace as error:
            raise WorkbookImportError(key, item.row, str(error)) from None
    if replace:
        conn.execute(
            "DELETE FROM trip_section_entries WHERE trip_id = %s AND kind = %s AND section_id IS NULL",
            (trip, kind),
        )
    if entries:
        with conn.cursor() as cursor:
            cursor.executemany(
                "INSERT INTO trip_section_entries (id, trip_id, kind, values_json) VALUES (%s, %s, %s, %s)", entries,
            )
    return targets


def apply_workbook(conn: Connection[DictRow], trip: UUID, draft: WorkbookImport) -> WorkbookTargets:
    """Return transaction-local target IDs for supported worksheet attachments."""
    targets: WorkbookTargets = {}
    sheets, replace = draft.sheets, draft.mode == "replace"
    present = sheets.model_fields_set
    guarded = conn.execute(
        "SELECT settlement_started FROM trips WHERE id = %s", (trip,),
    ).fetchone()["settlement_started"]
    if guarded and "people" in present:
        raise WorkbookImportError("people", None, "Members cannot be imported after settlement has started.", code="settlement_members")
    if guarded and replace and "expenses" in present:
        raise WorkbookImportError("expenses", None, "Expenses cannot be replaced after settlement has started.", code="settlement_expenses")
    if replace and "expenses" in present:
        conn.execute("DELETE FROM trip_expenses WHERE trip_id = %s", (trip,))
    if "activities" in present:
        _write_days(conn, trip, sheets.activities, replace)
    if "people" in present:
        _apply_people(conn, trip, sheets.people, replace)
    if "expenses" in present:
        expenses = _apply_expenses(conn, trip, sheets.expenses, draft.expected_revision)
        targets.update({("expenses", row): target for row, target in expenses.items()})
    for field, key, kind in (
        ("hotels", "hotels", "lodging"),
        ("transit", "transit", "ride"),
        ("rental_vehicles", "rentalVehicles", "rental"),
        ("check_ins", "checkIns", "check-in"),
        ("food_places", "foodPlaces", "food"),
    ):
        if field in present:
            inserted = _apply_entries(conn, trip, key, kind, getattr(sheets, field), replace)
            if key in ("hotels", "foodPlaces"):
                targets.update({(key, row): target for row, target in inserted.items()})
    return targets
