from collections.abc import Sequence
from datetime import date
from pathlib import Path
import sqlite3
from typing import Protocol
from uuid import UUID

from ..models.itinerary import Activity, ImportMode, TripSummary
from .database import SqliteDatabase


class ItineraryRepository(Protocol):
    def list_trips(self) -> Sequence[TripSummary]: ...
    def create_trip(self, trip: TripSummary) -> None: ...
    def get_trip(self, trip_id: UUID) -> TripSummary | None: ...
    def list_activities(self, trip_id: UUID) -> Sequence[tuple[date, Activity]]: ...
    def add_activity(self, trip_id: UUID, day: date, activity: Activity) -> None: ...
    def update_activity(self, trip_id: UUID, day: date, activity: Activity) -> bool: ...
    def replace_share_digest(self, trip_id: UUID, digest: str) -> None: ...
    def get_share_digest(self, trip_id: UUID) -> str | None: ...
    def import_activities(
        self, trip_id: UUID, mode: ImportMode, days: list[tuple[date, list[Activity]]],
        expected_ids: dict[date, list[UUID]],
    ) -> bool: ...


class SqliteItineraryRepository:
    """Local development adapter; SQL and connection handling stay here."""

    def __init__(self, path: Path):
        self.db = SqliteDatabase(path)

    def initialize(self) -> None:
        self.db.path.parent.mkdir(parents=True, exist_ok=True)
        with self.db.connect() as connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS trips (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    start_date TEXT NOT NULL,
                    end_date TEXT NOT NULL CHECK (end_date >= start_date)
                );

                CREATE TABLE IF NOT EXISTS activities (
                    id TEXT PRIMARY KEY,
                    trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
                    day TEXT NOT NULL,
                    title TEXT NOT NULL,
                    time TEXT NOT NULL,
                    location TEXT NOT NULL,
                    notes TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS share_links (
                    trip_id TEXT PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
                    digest TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS activities_by_trip_day
                    ON activities(trip_id, day);
                """
            )

    def list_trips(self) -> list[TripSummary]:
        with self.db.connect() as connection:
            rows = connection.execute(
                "SELECT id, title, start_date, end_date FROM trips "
                "ORDER BY start_date DESC, title, id"
            ).fetchall()
        return [TripSummary.model_validate(dict(row)) for row in rows]

    def create_trip(self, trip: TripSummary) -> None:
        with self.db.connect() as connection:
            connection.execute(
                "INSERT INTO trips (id, title, start_date, end_date) VALUES (?, ?, ?, ?)",
                (str(trip.id), trip.title, trip.start_date.isoformat(), trip.end_date.isoformat()),
            )

    def get_trip(self, trip_id: UUID) -> TripSummary | None:
        with self.db.connect() as connection:
            row = connection.execute(
                "SELECT id, title, start_date, end_date FROM trips WHERE id = ?",
                (str(trip_id),),
            ).fetchone()
        return TripSummary.model_validate(dict(row)) if row is not None else None

    def list_activities(self, trip_id: UUID) -> list[tuple[date, Activity]]:
        with self.db.connect() as connection:
            rows = connection.execute(
                "SELECT day, id, title, time, location, notes FROM activities "
                "WHERE trip_id = ? ORDER BY day, (time = ''), time, rowid",
                (str(trip_id),),
            ).fetchall()
        results = []
        for row in rows:
            fields = dict(row)
            day = date.fromisoformat(fields.pop("day"))
            results.append((day, Activity.model_validate(fields)))
        return results

    @staticmethod
    def _insert_activity(
        connection: sqlite3.Connection, trip_id: UUID, day: date, activity: Activity
    ) -> None:
        connection.execute(
            "INSERT INTO activities (id, trip_id, day, title, time, location, notes) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (str(activity.id), str(trip_id), day.isoformat(), activity.title,
             activity.time, activity.location, activity.notes),
        )

    def add_activity(self, trip_id: UUID, day: date, activity: Activity) -> None:
        with self.db.connect() as connection:
            self._insert_activity(connection, trip_id, day, activity)

    def update_activity(self, trip_id: UUID, day: date, activity: Activity) -> bool:
        with self.db.connect() as connection:
            result = connection.execute(
                "UPDATE activities SET title = ?, time = ?, location = ?, notes = ? "
                "WHERE id = ? AND trip_id = ? AND day = ?",
                (activity.title, activity.time, activity.location, activity.notes,
                 str(activity.id), str(trip_id), day.isoformat()),
            )
            return result.rowcount == 1

    def replace_share_digest(self, trip_id: UUID, digest: str) -> None:
        with self.db.connect() as connection:
            connection.execute(
                "INSERT INTO share_links (trip_id, digest) VALUES (?, ?) "
                "ON CONFLICT (trip_id) DO UPDATE SET digest = excluded.digest",
                (str(trip_id), digest),
            )

    def get_share_digest(self, trip_id: UUID) -> str | None:
        with self.db.connect() as connection:
            row = connection.execute(
                "SELECT digest FROM share_links WHERE trip_id = ?", (str(trip_id),)
            ).fetchone()
        return row["digest"] if row is not None else None

    def import_activities(
        self, trip_id: UUID, mode: ImportMode, days: list[tuple[date, list[Activity]]],
        expected_ids: dict[date, list[UUID]],
    ) -> bool:
        with self.db.connect() as connection:
            # Reserve the write lock before checking any day, so another writer
            # cannot change the confirmed IDs between the check and replacement.
            connection.execute("BEGIN IMMEDIATE")
            if mode == "replace":
                for day, _ in days:
                    rows = connection.execute(
                        "SELECT id FROM activities WHERE trip_id = ? AND day = ? ORDER BY id",
                        (str(trip_id), day.isoformat()),
                    ).fetchall()
                    if [row["id"] for row in rows] != sorted(map(str, expected_ids[day])):
                        return False

            for day, activities in days:
                if mode == "replace":
                    connection.execute(
                        "DELETE FROM activities WHERE trip_id = ? AND day = ?",
                        (str(trip_id), day.isoformat()),
                    )
                for activity in activities:
                    self._insert_activity(connection, trip_id, day, activity)
        return True
