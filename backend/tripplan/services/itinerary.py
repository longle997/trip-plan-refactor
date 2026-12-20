from collections import defaultdict
from datetime import date
from uuid import UUID, uuid4

from ..models.itinerary import Activity, ActivityDraft, ActivityEdit, Day, ItineraryImport, Trip, TripAccess, TripDraft, TripSummary
from ..repositories.collaboration import AccessDenied, EditorRole
from ..repositories.itinerary import ItineraryRepository, Snapshot
from ..utils.calendar import inclusive_dates
from ..utils.tokens import new_token, token_digest


class NotFound(Exception):
    """A requested trip, day, or activity does not exist."""


class InvalidImport(Exception):
    """A batch cannot be applied to this trip."""


class ItineraryService:
    def __init__(self, repository: ItineraryRepository):
        self.repository = repository

    def list_trips(self, owner_id: UUID) -> list[TripSummary]:
        return list(self.repository.list_trips(owner_id))

    def create_trip(self, draft: TripDraft, owner_id: UUID) -> Trip:
        summary = TripSummary(id=uuid4(), **draft.model_dump())
        self.repository.create_trip(summary, owner_id)
        return self._assemble(summary, 0, {})

    def require_editor(self, trip_id: UUID, actor: UUID) -> EditorRole:
        role = self.repository.editor_role(trip_id, actor)
        if role is None:
            raise AccessDenied
        return role

    def accessible(self, trip_id: UUID, actor: UUID | None, view_key: str | None) -> tuple[TripAccess, Trip]:
        access, snapshot = self.repository.accessible(trip_id, actor, token_digest(view_key))
        return access, self._from_snapshot(snapshot)

    def get_trip(self, trip_id: UUID) -> Trip:
        snapshot = self.repository.read_itinerary(trip_id)
        if snapshot is None:
            raise NotFound("Trip not found.")
        return self._from_snapshot(snapshot)

    def _from_snapshot(self, snapshot: Snapshot) -> Trip:
        summary, revision, activities = snapshot
        by_day: dict[date, list[Activity]] = defaultdict(list)
        for day, activity in activities:
            by_day[day].append(activity)
        return self._assemble(summary, revision, by_day)

    def create_activity(self, trip_id: UUID, day: date, draft: ActivityDraft, actor: UUID) -> Activity:
        self._require_day(trip_id, day)
        activity = Activity(id=uuid4(), **draft.model_dump())
        self.repository.add_activity(trip_id, day, activity, actor)
        return activity

    def edit_activity(
        self, trip_id: UUID, day: date, activity_id: UUID, draft: ActivityEdit, actor: UUID
    ) -> Activity:
        self._require_day(trip_id, day)
        activity = Activity(id=activity_id, **draft.model_dump(exclude={"expected_revision"}))
        if not self.repository.update_activity(trip_id, day, activity, draft.expected_revision, actor):
            raise NotFound("Activity not found.")
        return activity

    def rotate_share_key(self, trip_id: UUID, actor: UUID) -> str:
        key = new_token()
        digest = token_digest(key)
        assert digest is not None
        self.repository.replace_share_digest(trip_id, digest, actor)
        return key

    def import_activities(self, trip_id: UUID, draft: ItineraryImport, actor: UUID) -> Trip:
        summary = self._require_trip(trip_id)
        if any(not summary.start_date <= row.date <= summary.end_date for row in draft.days):
            raise InvalidImport("All import dates must fall inside the trip.")
        activities = [
            (row.date, [Activity(id=uuid4(), **item.model_dump()) for item in row.activities])
            for row in draft.days
        ]
        expected_ids = {
            row.date: row.expected_activity_ids
            for row in draft.days
            if row.expected_activity_ids is not None
        }
        self.repository.import_activities(trip_id, draft.mode, activities, expected_ids, draft.expected_revision, actor)
        return self.get_trip(trip_id)

    def _require_trip(self, trip_id: UUID) -> TripSummary:
        summary = self.repository.get_trip(trip_id)
        if summary is None:
            raise NotFound("Trip not found.")
        return summary

    def _require_day(self, trip_id: UUID, day: date) -> None:
        trip = self._require_trip(trip_id)
        if not trip.start_date <= day <= trip.end_date:
            raise NotFound("Trip day not found.")

    @staticmethod
    def _assemble(summary: TripSummary, revision: int, by_day: dict[date, list[Activity]]) -> Trip:
        days = [
            Day(date=day, activities=by_day.get(day, []))
            for day in inclusive_dates(summary.start_date, summary.end_date)
        ]
        return Trip(**summary.model_dump(), revision=revision, days=days)
