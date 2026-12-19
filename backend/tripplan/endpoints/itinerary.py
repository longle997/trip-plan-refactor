from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Path, Request

from ..models.itinerary import (
    AccessibleTrip, Activity, ActivityDraft, ActivityEdit, ItineraryImport, Trip, TripAccess, TripDraft, TripSummary,
)
from ..models.session import ShareLink
from ..services.itinerary import ItineraryService
from ..utils.calendar import IsoDate
from .session import is_signed_in, require_owner

router = APIRouter(prefix="/api")
TripDay = Annotated[IsoDate, Path()]
OwnerStatus = Annotated[bool, Depends(is_signed_in)]
OWNER_ONLY = [Depends(require_owner)]


def service_for(request: Request) -> ItineraryService:
    return request.app.state.itinerary


Service = Annotated[ItineraryService, Depends(service_for)]


def describe_access(trip: Trip, access: TripAccess) -> AccessibleTrip:
    return AccessibleTrip(**trip.model_dump(), access=access)


@router.get("/health")
def get_health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/trips", dependencies=OWNER_ONLY)
def list_trips(service: Service) -> list[TripSummary]:
    return service.list_trips()


@router.post("/trips", status_code=201, dependencies=OWNER_ONLY)
def create_trip(body: TripDraft, service: Service) -> AccessibleTrip:
    return describe_access(service.create_trip(body), "owner")


@router.get("/trips/{trip_id}")
def get_trip(
    trip_id: UUID, service: Service, owner: OwnerStatus,
    view_key: Annotated[str | None, Header(alias="X-Trip-View-Key")] = None,
) -> AccessibleTrip:
    if owner:
        return describe_access(service.get_trip(trip_id), "owner")
    return describe_access(service.get_shared_trip(trip_id, view_key), "viewer")


@router.post("/trips/{trip_id}/days/{day}/activities", status_code=201, dependencies=OWNER_ONLY)
def create_activity(trip_id: UUID, day: TripDay, body: ActivityDraft, service: Service) -> Activity:
    return service.create_activity(trip_id, day, body)


@router.put("/trips/{trip_id}/days/{day}/activities/{activity_id}", dependencies=OWNER_ONLY)
def edit_activity(
    trip_id: UUID, day: TripDay, activity_id: UUID, body: ActivityEdit, service: Service
) -> Activity:
    return service.edit_activity(trip_id, day, activity_id, body)


@router.post("/trips/{trip_id}/share-link", dependencies=OWNER_ONLY)
def rotate_share_link(trip_id: UUID, service: Service) -> ShareLink:
    return ShareLink(key=service.rotate_share_key(trip_id))


@router.post("/trips/{trip_id}/itinerary-import", dependencies=OWNER_ONLY)
def import_itinerary(trip_id: UUID, body: ItineraryImport, service: Service) -> AccessibleTrip:
    return describe_access(service.import_activities(trip_id, body), "owner")
