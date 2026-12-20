from collections.abc import Sequence
from datetime import date
from typing import Protocol
from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow

from ..models.itinerary import Activity, ImportMode, TripSummary
from .database import PostgresDatabase


class RevisionConflict(Exception):
    """A mutation was based on a snapshot that is no longer current."""


class ItineraryRepository(Protocol):
    def list_trips(self, owner_id: UUID) -> Sequence[TripSummary]: ...
    def create_trip(self, trip: TripSummary, owner_id: UUID) -> None: ...
    def is_owner(self, trip_id: UUID, owner_id: UUID) -> bool: ...
    def get_trip(self, trip_id: UUID) -> TripSummary | None: ...
    def read_itinerary(self, trip_id: UUID) -> tuple[TripSummary, int, list[tuple[date, Activity]]] | None: ...
    def add_activity(self, trip_id: UUID, day: date, activity: Activity) -> None: ...
    def update_activity(self, trip_id: UUID, day: date, activity: Activity, expected_revision: int) -> bool: ...
    def replace_share_digest(self, trip_id: UUID, digest: str) -> None: ...
    def get_share_digest(self, trip_id: UUID) -> str | None: ...
    def import_activities(
        self, trip_id: UUID, mode: ImportMode, days: list[tuple[date, list[Activity]]],
        expected_ids: dict[date, list[UUID]], expected_revision: int | None,
    ) -> None: ...


class PostgresItineraryRepository:
    def __init__(self, db: PostgresDatabase):
        self.db = db

    def list_trips(self, owner_id: UUID) -> list[TripSummary]:
        with self.db.connect() as conn:
            rows = conn.execute(
                "SELECT id, title, start_date, end_date FROM trips WHERE owner_id = %s ORDER BY start_date DESC, title, id",
                (owner_id,)
            ).fetchall()
        return [TripSummary.model_validate(row) for row in rows]

    def create_trip(self, trip: TripSummary, owner_id: UUID) -> None:
        with self.db.connect() as conn:
            conn.execute("INSERT INTO trips (id, title, start_date, end_date, owner_id) VALUES (%s, %s, %s, %s, %s)",
                         (trip.id, trip.title, trip.start_date, trip.end_date, owner_id))

    def is_owner(self, trip_id: UUID, owner_id: UUID) -> bool:
        with self.db.connect() as conn:
            return conn.execute(
                "SELECT 1 FROM trips WHERE id = %s AND owner_id = %s", (trip_id, owner_id)
            ).fetchone() is not None

    def get_trip(self, trip_id: UUID) -> TripSummary | None:
        with self.db.connect() as conn:
            row = conn.execute(
                "SELECT id, title, start_date, end_date FROM trips WHERE id = %s", (trip_id,)
            ).fetchone()
        return TripSummary.model_validate(row) if row is not None else None

    def read_itinerary(self, trip_id: UUID) -> tuple[TripSummary, int, list[tuple[date, Activity]]] | None:
        # Revision and rows must come from a single snapshot; otherwise a stale
        # editor could receive old rows paired with a newer revision.
        with self.db.connect(snapshot=True) as conn:
            trip = conn.execute(
                "SELECT id, title, start_date, end_date, revision FROM trips WHERE id = %s", (trip_id,)
            ).fetchone()
            if trip is None:
                return None
            rows = conn.execute(
                "SELECT day, id, title, time, location, notes FROM activities "
                "WHERE trip_id = %s ORDER BY day, (time = ''), time, position", (trip_id,)
            ).fetchall()
        activities = [(row.pop("day"), Activity.model_validate(row)) for row in rows]
        return TripSummary.model_validate(trip), trip["revision"], activities

    @staticmethod
    def _insert_activity(conn: Connection[DictRow], trip_id: UUID, day: date, activity: Activity) -> None:
        conn.execute(
            "INSERT INTO activities (id, trip_id, day, title, time, location, notes) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s)",
            (activity.id, trip_id, day, activity.title, activity.time, activity.location, activity.notes),
        )

    @staticmethod
    def _lock_trip(conn: Connection[DictRow], trip_id: UUID) -> int:
        # All itinerary writers take the same trip lock before touching rows.
        # Separate trips can still be written concurrently.
        row = conn.execute("SELECT revision FROM trips WHERE id = %s FOR UPDATE", (trip_id,)).fetchone()
        if row is None:
            raise LookupError("Trip no longer exists.")
        return row["revision"]

    @staticmethod
    def _bump(conn: Connection[DictRow], trip_id: UUID) -> None:
        conn.execute("UPDATE trips SET revision = revision + 1 WHERE id = %s", (trip_id,))

    def add_activity(self, trip_id: UUID, day: date, activity: Activity) -> None:
        with self.db.connect() as conn:
            self._lock_trip(conn, trip_id)
            self._insert_activity(conn, trip_id, day, activity)
            self._bump(conn, trip_id)

    def update_activity(self, trip_id: UUID, day: date, activity: Activity, expected_revision: int) -> bool:
        with self.db.connect() as conn:
            current = self._lock_trip(conn, trip_id)
            identity = (activity.id, trip_id, day)
            if conn.execute(
                "SELECT 1 FROM activities WHERE id = %s AND trip_id = %s AND day = %s", identity
            ).fetchone() is None:
                return False
            if current != expected_revision:
                raise RevisionConflict("The itinerary changed. Reload it before editing again.")
            conn.execute(
                "UPDATE activities SET title = %s, time = %s, location = %s, notes = %s "
                "WHERE id = %s AND trip_id = %s AND day = %s",
                (activity.title, activity.time, activity.location, activity.notes, *identity),
            )
            self._bump(conn, trip_id)
            return True

    def replace_share_digest(self, trip_id: UUID, digest: str) -> None:
        with self.db.connect() as conn:
            conn.execute(
                "INSERT INTO share_links (trip_id, digest) VALUES (%s, %s) "
                "ON CONFLICT (trip_id) DO UPDATE SET digest = excluded.digest", (trip_id, digest),
            )

    def get_share_digest(self, trip_id: UUID) -> str | None:
        with self.db.connect() as conn:
            row = conn.execute("SELECT s.digest FROM share_links s JOIN trips t ON s.trip_id = t.id "
                "WHERE t.id = %s AND t.owner_id IS NOT NULL", (trip_id,)).fetchone()
            return row["digest"] if row is not None else None

    def import_activities(
        self, trip_id: UUID, mode: ImportMode, days: list[tuple[date, list[Activity]]],
        expected_ids: dict[date, list[UUID]], expected_revision: int | None,
    ) -> None:
        with self.db.connect() as conn:
            current = self._lock_trip(conn, trip_id)
            if mode == "replace":
                conflict = "Activities changed after preview. Review the import again."
                if current != expected_revision:
                    raise RevisionConflict(conflict)
                for day, _ in days:
                    rows = conn.execute(
                        "SELECT id FROM activities WHERE trip_id = %s AND day = %s",
                        (trip_id, day),
                    ).fetchall()
                    if {row["id"] for row in rows} != set(expected_ids[day]):
                        raise RevisionConflict(conflict)
            for day, activities in days:
                if mode == "replace":
                    conn.execute("DELETE FROM activities WHERE trip_id = %s AND day = %s", (trip_id, day))
                for activity in activities:
                    self._insert_activity(conn, trip_id, day, activity)
            self._bump(conn, trip_id)
