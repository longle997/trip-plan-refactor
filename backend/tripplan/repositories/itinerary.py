from collections.abc import Callable, Sequence
from datetime import date
from hmac import compare_digest
from typing import Protocol
from uuid import UUID, uuid4

from psycopg import Connection
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from ..models.itinerary import Activity, Day, DaysEdit, ImportMode, ItineraryColumn, ListedTrip, ItineraryColumnsEdit, ItineraryMode, ItineraryPreferences, TripAccess, TripSummary
from ..models.finance import ContributionEdit, ExpenseEdit, FundEdit
from ..models.navigation import Member, Section
from ..models.attachments import AttachmentError, ManualPhotoInput, PreparedAttachment, PreparedImage, WorkbookAttachmentInput
from ..models.workbook import WorkbookImport
from ..models.polls import BallotCast, Poll, PollEdit
from ..models.workspace import BuiltinColumnKind, CustomSection, SectionData, SectionEntry
from ..utils.calendar import inclusive_dates
from .attachments import append_section_photo, delete_section_photo, write_expense_receipt, write_workbook_attachments
from .collaboration import AccessDenied, EditorRole, lock_for, role_for
from .database import PostgresDatabase
from .finance import (
    FinanceSnapshot, load_ledger, remove_contribution, remove_expense, update_fund, write_contribution, write_expense,
)
from .itinerary_columns import check_values, load_columns, replace_columns
from .navigation import default_expense_position, insert_member, load_members, load_sections, reconcile_sections, remove_member, save_sections, update_member
from .polls import cast_ballot, load_polls, remove_poll, reset_ballot, write_poll
from .workbook import WorkbookImportError, apply_workbook
from .workspace import custom_sections, load_section_data, remove_entry, write_builtin_columns, write_custom_section, write_entry


class RevisionConflict(Exception):
    """A mutation was based on a snapshot that is no longer current."""


class MissingDay(Exception):
    """No itinerary row resolves to this trip and day."""


class InvalidDay(Exception):
    """The requested day change is not representable safely."""


DayKey = date | UUID
Snapshot = tuple[TripSummary, int, list[Day], ItineraryMode, list[ItineraryColumn], list[Member], list[Section], SectionData, FinanceSnapshot, list[Poll]]


class ItineraryRepository(Protocol):
    def import_workbook(
        self, trip_id: UUID, actor: UUID, draft: WorkbookImport,
        prepare_attachments: Callable[[Sequence[WorkbookAttachmentInput]], list[PreparedAttachment]],
    ) -> None: ...
    def save_poll(self, trip: UUID, actor: UUID, poll: UUID, draft: PollEdit, *, edit: bool) -> bool: ...
    def delete_poll(self, trip: UUID, actor: UUID, poll: UUID, revision: int) -> bool: ...
    def cast_poll_ballot(self, trip: UUID, actor: UUID, poll: UUID, draft: BallotCast) -> bool: ...
    def reset_poll_ballot(self, trip: UUID, actor: UUID, poll: UUID, member: UUID, revision: int) -> bool: ...
    def save_expense(
        self, trip: UUID, actor: UUID, expense: UUID, draft: ExpenseEdit, *, edit: bool,
        prepare_receipt: Callable[[ManualPhotoInput], PreparedImage],
    ) -> bool: ...
    def delete_expense(self, trip: UUID, actor: UUID, expense: UUID, revision: int) -> bool: ...
    def save_fund(self, trip: UUID, actor: UUID, draft: FundEdit) -> None: ...
    def save_contribution(self, trip: UUID, actor: UUID, contribution: UUID, draft: ContributionEdit, *, edit: bool) -> bool: ...
    def delete_contribution(self, trip: UUID, actor: UUID, contribution: UUID, revision: int) -> bool: ...
    def update_section_columns(self, trip_id: UUID, actor: UUID, kind: BuiltinColumnKind, draft: ItineraryColumnsEdit) -> None: ...
    def save_section_entry(
        self, trip_id: UUID, actor: UUID, revision: int, entry: SectionEntry, *, edit: bool,
        prepare_photos: Sequence[Callable[[], PreparedImage]] = (),
    ) -> bool: ...
    def delete_section_entry(self, trip_id: UUID, actor: UUID, revision: int, entry_id: UUID) -> bool: ...
    def delete_attachment(self, trip_id: UUID, actor: UUID, revision: int, attachment_id: UUID) -> bool: ...
    def save_custom_section(self, trip_id: UUID, actor: UUID, revision: int, section: CustomSection, confirmed: list[UUID], *, edit: bool) -> bool: ...
    def save_member(self, trip_id: UUID, actor: UUID, revision: int, member: Member, *, edit: bool) -> bool: ...
    def delete_member(self, trip_id: UUID, actor: UUID, revision: int, member_id: UUID) -> bool: ...
    def update_sections(self, trip_id: UUID, actor: UUID, revision: int, sections: list[Section]) -> None: ...
    def list_trips(self, owner_id: UUID) -> Sequence[ListedTrip]: ...
    def create_trip(self, trip: TripSummary, owner_id: UUID, mode: ItineraryMode) -> None: ...
    def delete_trip(self, trip_id: UUID, owner_id: UUID, expected_revision: int) -> None: ...
    def editor_role(self, trip_id: UUID, actor: UUID) -> EditorRole | None: ...
    def accessible(self, trip_id: UUID, actor: UUID | None, digest: str | None) -> tuple[TripAccess, Snapshot]: ...
    def get_trip(self, trip_id: UUID) -> TripSummary | None: ...
    def read_itinerary(self, trip_id: UUID) -> Snapshot | None: ...
    def add_activity(self, trip_id: UUID, day: DayKey, activity: Activity, actor: UUID) -> None: ...
    def update_activity(self, trip_id: UUID, day: DayKey, activity: Activity, expected_revision: int, actor: UUID, *, set_day_part: bool, set_custom_values: bool, move_to: UUID | None = None) -> Activity | None: ...
    def update_preferences(self, trip_id: UUID, actor: UUID, draft: ItineraryPreferences) -> None: ...
    def update_columns(self, trip_id: UUID, actor: UUID, draft: ItineraryColumnsEdit) -> None: ...
    def add_day(self, trip_id: UUID, actor: UUID, revision: int, value: date | None) -> None: ...
    def save_days(self, trip_id: UUID, actor: UUID, draft: DaysEdit) -> None: ...
    def add_first_activity(self, trip_id: UUID, actor: UUID, revision: int, activity: Activity) -> None: ...
    def delete_activity(self, trip_id: UUID, day: DayKey, activity_id: UUID, revision: int, actor: UUID) -> bool: ...
    def replace_share_digest(self, trip_id: UUID, digest: str, actor: UUID) -> None: ...
    def import_activities(
        self, trip_id: UUID, mode: ImportMode, days: list[tuple[date, list[Activity]]],
        expected_ids: dict[date, list[UUID]], expected_revision: int | None, actor: UUID,
    ) -> None: ...


# Trip dates come from the dated itinerary days, so edits and imports reach every view.
DAY_RANGE = """CROSS JOIN LATERAL (SELECT min(date) AS start_date, max(date) AS end_date
                     FROM itinerary_days WHERE trip_id = t.id) d"""


class PostgresItineraryRepository:
    def __init__(self, db: PostgresDatabase):
        self.db = db

    def list_trips(self, owner_id: UUID) -> list[ListedTrip]:
        with self.db.connect() as conn:
            rows = conn.execute(
                f"""SELECT t.id, t.title, d.start_date, d.end_date,
                            CASE WHEN t.owner_id = %(user)s THEN 'owner' ELSE 'editor' END AS access
                     FROM trips t {DAY_RANGE}
                     WHERE t.owner_id = %(user)s OR (t.owner_id IS NOT NULL AND EXISTS
                       (SELECT 1 FROM trip_editor_grants g WHERE g.trip_id = t.id AND g.user_id = %(user)s))
                     ORDER BY d.start_date DESC NULLS LAST, t.title, t.id""",
                {"user": owner_id},
            ).fetchall()
        return [ListedTrip.model_validate(row) for row in rows]

    def delete_trip(self, trip_id: UUID, owner_id: UUID, expected_revision: int) -> None:
        with self.db.connect() as conn:
            revision, _ = lock_for(conn, trip_id, owner_id, owner_only=True)
            if revision != expected_revision:
                raise RevisionConflict("The trip changed. Reload before deleting it.")
            conn.execute("DELETE FROM trips WHERE id = %s", (trip_id,))

    def create_trip(self, trip: TripSummary, owner_id: UUID, mode: ItineraryMode) -> None:
        dates = (inclusive_dates(trip.start_date, trip.end_date)
                 if trip.start_date is not None and trip.end_date is not None else (None,))
        with self.db.connect() as conn:
            conn.execute(
                "INSERT INTO trips (id, title, start_date, end_date, owner_id, itinerary_mode) VALUES (%s, %s, %s, %s, %s, %s)",
                (trip.id, trip.title, trip.start_date, trip.end_date, owner_id, mode),
            )
            with conn.cursor() as cursor:
                cursor.executemany(
                    "INSERT INTO itinerary_days (id, trip_id, date, position) VALUES (%s, %s, %s, %s)",
                    [(uuid4(), trip.id, day, position) for position, day in
                     enumerate(dates)],
                )

    def editor_role(self, trip_id: UUID, actor: UUID) -> EditorRole | None:
        with self.db.connect(snapshot=True) as conn:
            return role_for(conn, trip_id, actor)

    def get_trip(self, trip_id: UUID) -> TripSummary | None:
        with self.db.connect() as conn:
            row = conn.execute(
                "SELECT id, title, start_date, end_date FROM trips WHERE id = %s", (trip_id,)
            ).fetchone()
        return TripSummary.model_validate(row) if row is not None else None

    def read_itinerary(self, trip_id: UUID) -> Snapshot | None:
        with self.db.connect(snapshot=True) as conn:
            return self._snapshot(conn, trip_id)

    def accessible(self, trip_id: UUID, actor: UUID | None, digest: str | None) -> tuple[TripAccess, Snapshot]:
        # Role, viewer link, revision and itinerary are checked in one snapshot.
        with self.db.connect(snapshot=True) as conn:
            role: TripAccess | None = role_for(conn, trip_id, actor)
            if role is None and digest is not None:
                row = conn.execute(
                    """SELECT s.digest FROM share_links s JOIN trips t ON s.trip_id = t.id
                         WHERE t.id = %s AND t.owner_id IS NOT NULL""", (trip_id,),
                ).fetchone()
                if row is not None and compare_digest(row["digest"], digest):
                    role = "viewer"
            if role is None:
                raise AccessDenied
            snapshot = self._snapshot(conn, trip_id, include_contacts=role != "viewer",
                                      poll_account=actor if role != "viewer" else None)
            if snapshot is None:
                raise AccessDenied
            return role, snapshot

    @staticmethod
    def _snapshot(
        conn: Connection[DictRow], trip_id: UUID, *, include_contacts: bool = True, poll_account: UUID | None = None,
    ) -> Snapshot | None:
        trip = conn.execute(
            f"SELECT t.id, t.title, d.start_date, d.end_date, t.revision, t.itinerary_mode, t.itinerary_columns, "
            f"t.workspace_sections, t.time_zone FROM trips t {DAY_RANGE} WHERE t.id = %s", (trip_id,),
        ).fetchone()
        if trip is None:
            return None
        days = {
            row["id"]: Day(**row, activities=[])
            for row in conn.execute(
                "SELECT id, date FROM itinerary_days WHERE trip_id = %s ORDER BY position", (trip_id,)
            ).fetchall()
        }
        rows = conn.execute(
            "SELECT day_id, id, title, time, location, notes, day_part, custom_values, lat, lng, map_url FROM activities "
            "WHERE trip_id = %s ORDER BY (time = ''), time, position", (trip_id,),
        ).fetchall()
        for row in rows:
            day_id = row.pop("day_id")
            days[day_id].activities.append(Activity.model_validate(row))
        data = load_section_data(conn, trip_id, include_contacts=include_contacts)
        return (
            TripSummary.model_validate(trip), trip["revision"], list(days.values()), trip["itinerary_mode"],
            [ItineraryColumn.model_validate(item) for item in trip["itinerary_columns"]],
            load_members(conn, trip_id, include_contacts=include_contacts),
            load_sections(trip["workspace_sections"], [section.id for section in data.custom_sections]),
            data, load_ledger(conn, trip_id), load_polls(conn, trip_id, poll_account),
        )

    @staticmethod
    def _resolve_day(conn: Connection[DictRow], trip_id: UUID, day: DayKey) -> UUID:
        query = (
            "SELECT id FROM itinerary_days WHERE trip_id = %s AND id = %s" if isinstance(day, UUID)
            else "SELECT id FROM itinerary_days WHERE trip_id = %s AND date = %s"
        )
        row = conn.execute(query, (trip_id, day)).fetchone()
        if row is None:
            raise MissingDay
        return row["id"]

    @staticmethod
    def _insert_activity(conn: Connection[DictRow], trip_id: UUID, day_id: UUID, activity: Activity) -> None:
        conn.execute(
            "INSERT INTO activities (id, trip_id, day_id, title, time, location, notes, day_part, custom_values, lat, lng, map_url) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (activity.id, trip_id, day_id, activity.title, activity.time, activity.location, activity.notes, activity.day_part,
             Jsonb({str(key): value for key, value in activity.custom_values.items()}),
             activity.lat, activity.lng, activity.map_url),
        )

    @staticmethod
    def _bump(conn: Connection[DictRow], trip_id: UUID, *, settlement_started: bool = False) -> None:
        if settlement_started:
            conn.execute("UPDATE trips SET revision = revision + 1, settlement_started = TRUE WHERE id = %s", (trip_id,))
        else:
            conn.execute("UPDATE trips SET revision = revision + 1 WHERE id = %s", (trip_id,))

    @staticmethod
    def _lock_revision(
        conn: Connection[DictRow], trip_id: UUID, actor: UUID, revision: int, *, owner_only: bool = False,
    ) -> None:
        current, _ = lock_for(conn, trip_id, actor, owner_only=owner_only)
        if current != revision:
            raise RevisionConflict("The itinerary changed. Reload it before editing again.")

    def save_member(self, trip_id: UUID, actor: UUID, revision: int, member: Member, *, edit: bool) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, revision)
            if edit:
                if not update_member(conn, trip_id, member):
                    return False
            else:
                insert_member(conn, trip_id, member)
            self._bump(conn, trip_id)
            return True

    def delete_member(self, trip_id: UUID, actor: UUID, revision: int, member_id: UUID) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, revision)
            if not remove_member(conn, trip_id, member_id):
                return False
            self._bump(conn, trip_id)
            return True

    def update_sections(self, trip_id: UUID, actor: UUID, revision: int, sections: list[Section]) -> None:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, revision)
            raw = conn.execute("SELECT workspace_sections FROM trips WHERE id = %s", (trip_id,)).fetchone()
            saved = raw["workspace_sections"]
            current = load_sections(saved, [item.id for item in custom_sections(conn, trip_id)])
            updated = reconcile_sections(current, sections)
            if not any(item.id == "expenses" for item in sections) and not any(
                item["id"] == "expenses" for item in (saved or [])
            ):
                updated = default_expense_position(updated)
            save_sections(conn, trip_id, updated)
            self._bump(conn, trip_id)

    def save_section_entry(
        self, trip_id: UUID, actor: UUID, revision: int, entry: SectionEntry, *, edit: bool,
        prepare_photos: Sequence[Callable[[], PreparedImage]] = (),
    ) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, revision)
            saved = write_entry(conn, trip_id, entry, edit=edit)
            if saved:
                for prepare_photo in prepare_photos:
                    append_section_photo(conn, trip_id, entry.id, entry.kind, prepare_photo())
                self._bump(conn, trip_id)
            return saved

    def delete_section_entry(self, trip_id: UUID, actor: UUID, revision: int, entry_id: UUID) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, revision)
            removed = remove_entry(conn, trip_id, entry_id)
            if removed:
                self._bump(conn, trip_id)
            return removed

    def delete_attachment(self, trip_id: UUID, actor: UUID, revision: int, attachment_id: UUID) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, revision)
            removed = delete_section_photo(conn, trip_id, attachment_id)
            if removed:
                self._bump(conn, trip_id)
            return removed

    def save_custom_section(
        self, trip_id: UUID, actor: UUID, revision: int, section: CustomSection, confirmed: list[UUID], *, edit: bool,
    ) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, revision)
            saved = write_custom_section(conn, trip_id, section, confirmed, edit=edit)
            if saved:
                self._bump(conn, trip_id)
            return saved

    def update_section_columns(
        self, trip_id: UUID, actor: UUID, kind: BuiltinColumnKind, draft: ItineraryColumnsEdit,
    ) -> None:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, draft.expected_revision)
            write_builtin_columns(conn, trip_id, kind, draft.columns, draft.confirm_removed_ids)
            self._bump(conn, trip_id)

    def save_expense(
        self, trip: UUID, actor: UUID, expense: UUID, draft: ExpenseEdit, *, edit: bool,
        prepare_receipt: Callable[[ManualPhotoInput], PreparedImage],
    ) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip, actor, draft.expected_revision)
            if not write_expense(conn, trip, expense, draft, edit=edit):
                return False
            if draft.receipt is not None:
                write_expense_receipt(conn, trip, expense, prepare_receipt(draft.receipt))
            self._bump(conn, trip, settlement_started=True)
            return True

    def delete_expense(self, trip: UUID, actor: UUID, expense: UUID, revision: int) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip, actor, revision)
            if not remove_expense(conn, trip, expense):
                return False
            self._bump(conn, trip)
            return True

    def save_fund(self, trip: UUID, actor: UUID, draft: FundEdit) -> None:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip, actor, draft.expected_revision)
            update_fund(conn, trip, int(draft.initial_amount))
            self._bump(conn, trip)

    def save_contribution(
        self, trip: UUID, actor: UUID, contribution: UUID, draft: ContributionEdit, *, edit: bool,
    ) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip, actor, draft.expected_revision)
            if not write_contribution(conn, trip, contribution, draft, edit=edit):
                return False
            self._bump(conn, trip, settlement_started=True)
            return True

    def delete_contribution(self, trip: UUID, actor: UUID, contribution: UUID, revision: int) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip, actor, revision)
            if not remove_contribution(conn, trip, contribution):
                return False
            self._bump(conn, trip)
            return True

    def save_poll(self, trip: UUID, actor: UUID, poll: UUID, draft: PollEdit, *, edit: bool) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip, actor, draft.expected_revision)
            changed = write_poll(conn, trip, poll, draft, edit=edit)
            if changed:
                self._bump(conn, trip)
            return changed

    def delete_poll(self, trip: UUID, actor: UUID, poll: UUID, revision: int) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip, actor, revision)
            changed = remove_poll(conn, trip, poll)
            if changed:
                self._bump(conn, trip)
            return changed

    def cast_poll_ballot(self, trip: UUID, actor: UUID, poll: UUID, draft: BallotCast) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip, actor, draft.expected_revision)
            changed = cast_ballot(conn, trip, poll, actor, draft.option_id)
            if changed:
                self._bump(conn, trip)
            return changed

    def reset_poll_ballot(self, trip: UUID, actor: UUID, poll: UUID, member: UUID, revision: int) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip, actor, revision, owner_only=True)
            changed = reset_ballot(conn, trip, poll, member)
            if changed:
                self._bump(conn, trip)
            return changed

    def update_preferences(self, trip_id: UUID, actor: UUID, draft: ItineraryPreferences) -> None:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, draft.expected_revision)
            if "time_zone" in draft.model_fields_set:
                conn.execute(
                    "UPDATE trips SET title = %s, itinerary_mode = %s, time_zone = %s, revision = revision + 1 WHERE id = %s",
                    (draft.title, draft.itinerary_mode, draft.time_zone, trip_id),
                )
            else:
                conn.execute(
                    "UPDATE trips SET title = %s, itinerary_mode = %s, revision = revision + 1 WHERE id = %s",
                    (draft.title, draft.itinerary_mode, trip_id),
                )

    def update_columns(self, trip_id: UUID, actor: UUID, draft: ItineraryColumnsEdit) -> None:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, draft.expected_revision)
            replace_columns(conn, trip_id, draft)

    def add_day(self, trip_id: UUID, actor: UUID, revision: int, value: date | None) -> None:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, revision)
            if value is not None and conn.execute(
                "SELECT 1 FROM itinerary_days WHERE trip_id = %s AND date = %s", (trip_id, value)
            ).fetchone():
                raise InvalidDay("That date already belongs to another trip day.")
            sizing = conn.execute(
                "SELECT count(*) AS total, coalesce(max(position), -1) + 1 AS next_position "
                "FROM itinerary_days WHERE trip_id = %s", (trip_id,),
            ).fetchone()
            if sizing["total"] >= 366:
                raise InvalidDay("A trip can have at most 366 itinerary days.")
            conn.execute(
                "INSERT INTO itinerary_days (id, trip_id, date, position) VALUES (%s, %s, %s, %s)",
                (uuid4(), trip_id, value, sizing["next_position"]),
            )
            self._bump(conn, trip_id)

    def save_days(self, trip_id: UUID, actor: UUID, draft: DaysEdit) -> None:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, draft.expected_revision)
            stored = {row["id"]: row["date"] for row in conn.execute(
                "SELECT id, date FROM itinerary_days WHERE trip_id = %s", (trip_id,),
            ).fetchall()}
            if stored.keys() != {day.id for day in draft.days} | set(draft.removed_day_ids):
                raise InvalidDay("Every itinerary day must be kept or removed.")
            if draft.removed_day_ids:
                conn.execute("DELETE FROM itinerary_days WHERE trip_id = %s AND id = ANY(%s)",
                             (trip_id, draft.removed_day_ids))
            changed = [day for day in draft.days if stored[day.id] != day.date]
            if changed:
                # Dates are unique per trip, so free them all before days trade dates.
                conn.execute("UPDATE itinerary_days SET date = NULL WHERE trip_id = %s AND id = ANY(%s)",
                             (trip_id, [day.id for day in changed]))
                with conn.cursor() as cursor:
                    cursor.executemany("UPDATE itinerary_days SET date = %s WHERE trip_id = %s AND id = %s",
                                       [(day.date, trip_id, day.id) for day in changed])
            self._bump(conn, trip_id)

    def add_activity(self, trip_id: UUID, day: DayKey, activity: Activity, actor: UUID) -> None:
        with self.db.connect() as conn:
            lock_for(conn, trip_id, actor)
            if activity.custom_values:
                activity.custom_values = check_values(load_columns(conn, trip_id), activity.custom_values)
            self._insert_activity(conn, trip_id, self._resolve_day(conn, trip_id, day), activity)
            self._bump(conn, trip_id)

    def add_first_activity(self, trip_id: UUID, actor: UUID, revision: int, activity: Activity) -> None:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, revision)
            if conn.execute("SELECT 1 FROM itinerary_days WHERE trip_id = %s", (trip_id,)).fetchone():
                raise InvalidDay("Choose one of the trip's days for this activity.")
            if activity.custom_values:
                activity.custom_values = check_values(load_columns(conn, trip_id), activity.custom_values)
            day_id = uuid4()
            conn.execute(
                "INSERT INTO itinerary_days (id, trip_id, date, position) VALUES (%s, %s, NULL, 0)", (day_id, trip_id),
            )
            self._insert_activity(conn, trip_id, day_id, activity)
            self._bump(conn, trip_id)

    def update_activity(
        self, trip_id: UUID, day: DayKey, activity: Activity, expected_revision: int, actor: UUID,
        *, set_day_part: bool, set_custom_values: bool, move_to: UUID | None = None,
    ) -> Activity | None:
        with self.db.connect() as conn:
            current, _ = lock_for(conn, trip_id, actor)
            identity = (activity.id, trip_id, self._resolve_day(conn, trip_id, day))
            if not conn.execute(
                "SELECT 1 FROM activities WHERE id = %s AND trip_id = %s AND day_id = %s", identity,
            ).fetchone():
                return None
            if current != expected_revision:
                raise RevisionConflict("The itinerary changed. Reload it before editing again.")
            values = check_values(load_columns(conn, trip_id), activity.custom_values) if activity.custom_values else {}
            target = identity[2] if move_to is None else self._resolve_day(conn, trip_id, move_to)
            # A moved activity joins the end of its new day.
            position = ", position = DEFAULT" if target != identity[2] else ""
            updated = conn.execute(
                "UPDATE activities SET title = %s, time = %s, location = %s, notes = %s, day_id = %s, "
                "lat = %s, lng = %s, map_url = %s, "
                "day_part = CASE WHEN %s THEN %s ELSE day_part END, "
                f"custom_values = CASE WHEN %s THEN %s ELSE custom_values END{position} "
                "WHERE id = %s AND trip_id = %s AND day_id = %s "
                "RETURNING id, title, time, location, notes, day_part, custom_values, lat, lng, map_url",
                (activity.title, activity.time, activity.location, activity.notes, target,
                 activity.lat, activity.lng, activity.map_url, set_day_part, activity.day_part,
                 set_custom_values, Jsonb({str(key): value for key, value in values.items()}), *identity),
            ).fetchone()
            if updated is None:
                return None
            self._bump(conn, trip_id)
            return Activity.model_validate(updated)

    def delete_activity(
        self, trip_id: UUID, day: DayKey, activity_id: UUID, revision: int, actor: UUID,
    ) -> bool:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, revision)
            changed = conn.execute(
                "DELETE FROM activities WHERE id = %s AND trip_id = %s AND day_id = %s",
                (activity_id, trip_id, self._resolve_day(conn, trip_id, day)),
            ).rowcount
            if changed:
                self._bump(conn, trip_id)
            return changed == 1

    def replace_share_digest(self, trip_id: UUID, digest: str, actor: UUID) -> None:
        with self.db.connect() as conn:
            lock_for(conn, trip_id, actor, owner_only=True)
            conn.execute(
                "INSERT INTO share_links (trip_id, digest) VALUES (%s, %s) "
                "ON CONFLICT (trip_id) DO UPDATE SET digest = excluded.digest", (trip_id, digest),
            )

    def import_workbook(
        self, trip_id: UUID, actor: UUID, draft: WorkbookImport,
        prepare_attachments: Callable[[Sequence[WorkbookAttachmentInput]], list[PreparedAttachment]],
    ) -> None:
        with self.db.connect() as conn:
            self._lock_revision(conn, trip_id, actor, draft.expected_revision)
            try:
                prepared = prepare_attachments(draft.attachments)
                targets = apply_workbook(conn, trip_id, draft)
                write_workbook_attachments(conn, trip_id, prepared, targets)
            except AttachmentError as error:
                raise WorkbookImportError(error.sheet, error.row, str(error), code=error.code) from None
            self._bump(conn, trip_id)

    def import_activities(
        self, trip_id: UUID, mode: ImportMode, days: list[tuple[date, list[Activity]]],
        expected_ids: dict[date, list[UUID]], expected_revision: int | None, actor: UUID,
    ) -> None:
        with self.db.connect() as conn:
            current, _ = lock_for(conn, trip_id, actor)
            resolved = {day: self._resolve_day(conn, trip_id, day) for day, _ in days}
            if mode == "replace":
                conflict = "Activities changed after preview. Review the import again."
                if current != expected_revision:
                    raise RevisionConflict(conflict)
                for day, _ in days:
                    rows = conn.execute(
                        "SELECT id FROM activities WHERE trip_id = %s AND day_id = %s",
                        (trip_id, resolved[day]),
                    ).fetchall()
                    if {row["id"] for row in rows} != set(expected_ids[day]):
                        raise RevisionConflict(conflict)
            columns = load_columns(conn, trip_id) if any(a.custom_values for _, rows in days for a in rows) else []
            for day, activities in days:
                if mode == "replace":
                    conn.execute("DELETE FROM activities WHERE trip_id = %s AND day_id = %s", (trip_id, resolved[day]))
                for activity in activities:
                    if activity.custom_values:
                        activity.custom_values = check_values(columns, activity.custom_values)
                    self._insert_activity(conn, trip_id, resolved[day], activity)
            self._bump(conn, trip_id)
