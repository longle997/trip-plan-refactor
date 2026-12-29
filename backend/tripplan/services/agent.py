from uuid import UUID

from pydantic import ValidationError

from ..models.agent import (
    AgentError, CreateTripCommit, DraftLookup, ItineraryDraft, Location, LocationLookup,
    LocationSearch, OperationLookup, PrepareDraft, TripListQuery, TripLookup,
    error_envelope, ok_envelope,
)
from ..models.collaboration import Principal
from ..repositories.agent_workflow import AgentWorkflowRepository
from ..repositories.database import PostgresDatabase
from ..repositories.itinerary import PostgresItineraryRepository
from ..repositories.location_catalog import LocationCatalogRepository
from .journey import day_journey


def _offset(cursor: str | None) -> int:
    if cursor in (None, ""):
        return 0
    try:
        value = int(cursor)
    except ValueError as error:
        raise AgentError("VALIDATION_ERROR", "Cursor is not valid.") from error
    if value < 0:
        raise AgentError("VALIDATION_ERROR", "Cursor is not valid.")
    return value


def _next_cursor(offset: int, limit: int, extra: bool) -> str | None:
    return str(offset + limit) if extra else None


def dump_location(location: Location) -> dict:
    return location.model_dump(mode="json", by_alias=True)


class AgentService:
    def __init__(self, db: PostgresDatabase, origin: str):
        self.origin = origin.rstrip("/")
        self.catalog = LocationCatalogRepository(db)
        self.workflow = AgentWorkflowRepository(db)
        self.itinerary = PostgresItineraryRepository(db)

    def trip_url(self, trip_id: UUID) -> str:
        return f"{self.origin}/trips/{trip_id}"

    def approval_url(self, draft_id: UUID) -> str:
        return f"{self.origin}/ai/drafts/{draft_id}/review"

    def search_locations(self, arguments: dict) -> dict:
        try:
            query = LocationSearch.model_validate(arguments)
        except ValidationError as error:
            raise AgentError("VALIDATION_ERROR", error.errors()[0]["msg"]) from error
        offset = _offset(query.cursor)
        locations, extra = self.catalog.search(
            query.destination, query.query, query.category, query.preferred_tags, query.limit, offset,
        )
        return ok_envelope(locations=[dump_location(item) for item in locations], nextCursor=_next_cursor(offset, query.limit, extra))

    def get_location_details(self, arguments: dict) -> dict:
        try:
            lookup = LocationLookup.model_validate(arguments)
        except ValidationError as error:
            raise AgentError("VALIDATION_ERROR", error.errors()[0]["msg"]) from error
        location = self.catalog.get(lookup.id)
        if location is None:
            raise AgentError("NOT_FOUND_OR_FORBIDDEN", "Location not found.")
        return ok_envelope(location=dump_location(location))

    async def estimate_route(self, arguments: dict, client) -> dict:
        from ..models.agent import RouteEstimate
        try:
            body = RouteEstimate.model_validate(arguments)
        except ValidationError as error:
            raise AgentError("VALIDATION_ERROR", error.errors()[0]["msg"]) from error
        try:
            result = await day_journey(body.pins, client, body.profile)
        except Exception as error:
            raise AgentError("PROVIDER_UNAVAILABLE", "The route service is unavailable.") from error
        return ok_envelope(
            km=result.get("km"),
            limitations=["OSRM public graph; not live traffic"],
        )

    def get_profile(self, user: Principal) -> dict:
        return ok_envelope(displayName=user.display_name or "Traveler")

    def get_my_trips(self, user: Principal, arguments: dict) -> dict:
        try:
            query = TripListQuery.model_validate(arguments or {})
        except ValidationError as error:
            raise AgentError("VALIDATION_ERROR", error.errors()[0]["msg"]) from error
        offset = _offset(query.cursor)
        trips = list(self.itinerary.list_trips(user.id))
        window = trips[offset:offset + query.limit + 1]
        extra = len(window) > query.limit
        items = window[:query.limit]
        return ok_envelope(
            trips=[item.model_dump(mode="json", by_alias=True) for item in items],
            nextCursor=_next_cursor(offset, query.limit, extra),
        )

    def get_trip_details(self, user: Principal, arguments: dict) -> dict:
        try:
            lookup = TripLookup.model_validate(arguments)
        except ValidationError as error:
            raise AgentError("VALIDATION_ERROR", error.errors()[0]["msg"]) from error
        role = self.itinerary.editor_role(lookup.trip_id, user.id)
        snapshot = self.itinerary.read_itinerary(lookup.trip_id) if role is not None else None
        if role is None or snapshot is None:
            raise AgentError("NOT_FOUND_OR_FORBIDDEN", "Trip not found.")
        summary, revision, days, mode, *_rest = snapshot
        return ok_envelope(trip={
            "id": str(summary.id),
            "title": summary.title,
            "startDate": summary.start_date.isoformat() if summary.start_date else None,
            "endDate": summary.end_date.isoformat() if summary.end_date else None,
            "itineraryMode": mode,
            "revision": revision,
            "access": role,
            "tripUrl": self.trip_url(summary.id),
            "days": [
                {
                    "id": str(day.id),
                    "date": day.date.isoformat() if day.date else None,
                    "activities": [
                        {
                            "id": str(activity.id),
                            "title": activity.title,
                            "time": activity.time,
                            "location": activity.location,
                            "notes": activity.notes,
                            "lat": activity.lat,
                            "lng": activity.lng,
                            "mapUrl": activity.map_url,
                            "dayPart": activity.day_part,
                            "locationId": None,
                        }
                        for activity in day.activities
                    ],
                }
                for day in days
            ],
        })

    def prepare_trip_draft(self, user: Principal, arguments: dict) -> dict:
        try:
            body = PrepareDraft.model_validate(arguments)
        except ValidationError as error:
            raise AgentError("VALIDATION_ERROR", error.errors()[0]["msg"]) from error
        row = self.workflow.prepare(user.id, body.itinerary, body.draft_id)
        return ok_envelope(
            **self._draft_fields(row),
            warnings=self._warnings(body.itinerary),
        )

    def get_draft_status(self, user: Principal, arguments: dict) -> dict:
        try:
            lookup = DraftLookup.model_validate(arguments)
        except ValidationError as error:
            raise AgentError("VALIDATION_ERROR", error.errors()[0]["msg"]) from error
        row = self.workflow.get_draft(lookup.draft_id, user.id)
        if row is None:
            raise AgentError("NOT_FOUND_OR_FORBIDDEN", "Draft not found.")
        return ok_envelope(**self._draft_fields(row))

    def create_trip(self, user: Principal, arguments: dict) -> dict:
        try:
            body = CreateTripCommit.model_validate(arguments)
        except ValidationError as error:
            raise AgentError("VALIDATION_ERROR", error.errors()[0]["msg"]) from error
        row = self.workflow.commit(user.id, body.draft_id, body.revision, body.operation_id)
        trip_id = row["trip_id"]
        return ok_envelope(
            operationId=str(row["id"]),
            operationState=row["status"],
            tripId=str(trip_id) if trip_id else None,
            tripUrl=self.trip_url(trip_id) if trip_id else None,
        )

    def get_operation_status(self, user: Principal, arguments: dict) -> dict:
        try:
            lookup = OperationLookup.model_validate(arguments)
        except ValidationError as error:
            raise AgentError("VALIDATION_ERROR", error.errors()[0]["msg"]) from error
        row = self.workflow.get_operation(lookup.operation_id, user.id)
        if row is None:
            raise AgentError("NOT_FOUND_OR_FORBIDDEN", "Operation not found.")
        trip_id = row["trip_id"]
        return ok_envelope(
            operationId=str(row["id"]),
            operationState=row["status"],
            tripId=str(trip_id) if trip_id else None,
            tripUrl=self.trip_url(trip_id) if trip_id else None,
        )

    def read_draft(self, user: Principal, draft_id: UUID) -> dict:
        row = self.workflow.get_draft(draft_id, user.id)
        if row is None:
            raise AgentError("NOT_FOUND_OR_FORBIDDEN", "Draft not found.")
        return {
            **self._draft_fields(row),
            "itinerary": row["payload"],
        }

    def decide_draft(self, user: Principal, draft_id: UUID, approve: bool) -> dict:
        row = self.workflow.decide(draft_id, user.id, approve)
        return {
            **self._draft_fields(row),
            "itinerary": row["payload"],
        }

    def _draft_fields(self, row: dict) -> dict:
        expires = row["expires_at"]
        return {
            "draftId": str(row["id"]),
            "revision": row["revision"],
            "contentHash": row["content_hash"],
            "operationId": str(row["operation_id"]),
            "state": row["state"],
            "expiresAt": expires.isoformat() if hasattr(expires, "isoformat") else str(expires),
            "approvalUrl": self.approval_url(row["id"]),
        }

    def _warnings(self, itinerary: ItineraryDraft) -> list[str]:
        notes: list[str] = []
        for day in itinerary.days:
            for activity in day.activities:
                if not activity.location_id:
                    continue
                location = self.catalog.get(activity.location_id)
                if location is None:
                    notes.append(f"Unknown catalog id {activity.location_id}.")
                elif location.opening_hours is None:
                    notes.append(f"Unknown opening hours for {location.name}.")
                if len(notes) >= 10:
                    return notes
        return notes


def tool_result(payload: dict) -> dict:
    return payload


def catch_agent(error: AgentError) -> dict:
    return error_envelope(error.code, error.detail)
