from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Path, Request

from ..models.itinerary import (
    AccessibleTrip, Activity, ActivityDraft, ActivityEdit, ItineraryImport, Trip, TripAccess, TripDraft, TripSummary,
)
from ..models.session import ShareLink
from ..services.itinerary import ItineraryService
from ..utils.calendar import IsoDate
from .session import SignedIn, User

router = APIRouter(prefix="/api")
TripDay = Annotated[IsoDate, Path()]


def service_for(request: Request) -> ItineraryService:
    return request.app.state.itinerary


Service = Annotated[ItineraryService, Depends(service_for)]


def describe_access(trip: Trip, access: TripAccess) -> AccessibleTrip:
    return AccessibleTrip(**trip.model_dump(), access=access)


@router.get("/health")
def get_health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/trips")
def list_trips(service: Service, user: SignedIn) -> list[TripSummary]:
    return service.list_trips(user)


@router.post("/trips", status_code=201)
def create_trip(body: TripDraft, service: Service, user: SignedIn) -> AccessibleTrip:
    return describe_access(service.create_trip(body, user), "owner")


@router.get("/trips/{trip_id}")
def get_trip(
    trip_id: UUID, service: Service, user: User,
    view_key: Annotated[str | None, Header(alias="X-Trip-View-Key")] = None,
) -> AccessibleTrip:
    if service.is_owner(trip_id, user):
        return describe_access(service.get_trip(trip_id), "owner")
    return describe_access(service.get_shared_trip(trip_id, view_key), "viewer")


@router.post("/trips/{trip_id}/days/{day}/activities", status_code=201)
def create_activity(trip_id: UUID, day: TripDay, body: ActivityDraft, service: Service, user: SignedIn) -> Activity:
    service.require_owner(trip_id, user)
    return service.create_activity(trip_id, day, body)


@router.put("/trips/{trip_id}/days/{day}/activities/{activity_id}")
def edit_activity(
    trip_id: UUID, day: TripDay, activity_id: UUID, body: ActivityEdit, service: Service, user: SignedIn
) -> Activity:
    service.require_owner(trip_id, user)
    return service.edit_activity(trip_id, day, activity_id, body)


@router.post("/trips/{trip_id}/share-link")
def rotate_share_link(trip_id: UUID, service: Service, user: SignedIn) -> ShareLink:
    service.require_owner(trip_id, user)
    return ShareLink(key=service.rotate_share_key(trip_id))


@router.post("/trips/{trip_id}/itinerary-import")
def import_itinerary(trip_id: UUID, body: ItineraryImport, service: Service, user: SignedIn) -> AccessibleTrip:
    service.require_owner(trip_id, user)
    return describe_access(service.import_activities(trip_id, body), "owner")
