from collections.abc import Sequence
from datetime import date
from hmac import compare_digest
from typing import Protocol
from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow

from ..models.itinerary import Activity, ImportMode, TripAccess, TripSummary
from .collaboration import AccessDenied, EditorRole, lock_for, role_for
from .database import PostgresDatabase


class RevisionConflict(Exception):
    """A mutation was based on a snapshot that is no longer current."""


Snapshot = tuple[TripSummary, int, list[tuple[date, Activity]]]


class ItineraryRepository(Protocol):
    def list_trips(self, owner_id: UUID) -> Sequence[TripSummary]: ...
    def create_trip(self, trip: TripSummary, owner_id: UUID) -> None: ...
    def editor_role(self, trip_id: UUID, actor: UUID) -> EditorRole | None: ...
    def accessible(self, trip_id: UUID, actor: UUID | None, digest: str | None) -> tuple[TripAccess, Snapshot]: ...
    def get_trip(self, trip_id: UUID) -> TripSummary | None: ...
    def read_itinerary(self, trip_id: UUID) -> Snapshot | None: ...
    def add_activity(self, trip_id: UUID, day: date, activity: Activity, actor: UUID) -> None: ...
    def update_activity(self, trip_id: UUID, day: date, activity: Activity, expected_revision: int, actor: UUID) -> bool: ...
    def replace_share_digest(self, trip_id: UUID, digest: str, actor: UUID) -> None: ...
    def import_activities(
        self, trip_id: UUID, mode: ImportMode, days: list[tuple[date, list[Activity]]],
        expected_ids: dict[date, list[UUID]], expected_revision: int | None, actor: UUID,
    ) -> None: ...


class PostgresItineraryRepository:
    def __init__(self, db: PostgresDatabase):
        self.db = db

    def list_trips(self, owner_id: UUID) -> list[TripSummary]:
        with self.db.connect() as conn:
            rows = conn.execute(
                """SELECT t.id, t.title, t.start_date, t.end_date FROM trips t
                     WHERE t.owner_id = %(user)s OR (t.owner_id IS NOT NULL AND EXISTS
                       (SELECT 1 FROM trip_editor_grants g WHERE g.trip_id = t.id AND g.user_id = %(user)s))
                     ORDER BY t.start_date DESC, t.title, t.id""",
                {"user": owner_id},
            ).fetchall()
        return [TripSummary.model_validate(row) for row in rows]

    def create_trip(self, trip: TripSummary, owner_id: UUID) -> None:
        with self.db.connect() as conn:
            conn.execute("INSERT INTO trips (id, title, start_date, end_date, owner_id) VALUES (%s, %s, %s, %s, %s)",
                         (trip.id, trip.title, trip.start_date, trip.end_date, owner_id))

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
            snapshot = self._snapshot(conn, trip_id)
            if snapshot is None:
                raise AccessDenied
            return role, snapshot

    @staticmethod
    def _snapshot(conn: Connection[DictRow], trip_id: UUID) -> Snapshot | None:
        trip = conn.execute(
            "SELECT id, title, start_date, end_date, revision FROM trips WHERE id = %s", (trip_id,),
        ).fetchone()
        if trip is None:
            return None
        rows = conn.execute(
            "SELECT day, id, title, time, location, notes FROM activities "
            "WHERE trip_id = %s ORDER BY day, (time = ''), time, position", (trip_id,),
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
    def _bump(conn: Connection[DictRow], trip_id: UUID) -> None:
        conn.execute("UPDATE trips SET revision = revision + 1 WHERE id = %s", (trip_id,))

    def add_activity(self, trip_id: UUID, day: date, activity: Activity, actor: UUID) -> None:
        with self.db.connect() as conn:
            lock_for(conn, trip_id, actor)
            self._insert_activity(conn, trip_id, day, activity)
            self._bump(conn, trip_id)

    def update_activity(self, trip_id: UUID, day: date, activity: Activity, expected_revision: int, actor: UUID) -> bool:
        with self.db.connect() as conn:
            current, _ = lock_for(conn, trip_id, actor)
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

    def replace_share_digest(self, trip_id: UUID, digest: str, actor: UUID) -> None:
        with self.db.connect() as conn:
            lock_for(conn, trip_id, actor, owner_only=True)
            conn.execute(
                "INSERT INTO share_links (trip_id, digest) VALUES (%s, %s) "
                "ON CONFLICT (trip_id) DO UPDATE SET digest = excluded.digest", (trip_id, digest),
            )

    def import_activities(
        self, trip_id: UUID, mode: ImportMode, days: list[tuple[date, list[Activity]]],
        expected_ids: dict[date, list[UUID]], expected_revision: int | None, actor: UUID,
    ) -> None:
        with self.db.connect() as conn:
            current, _ = lock_for(conn, trip_id, actor)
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
