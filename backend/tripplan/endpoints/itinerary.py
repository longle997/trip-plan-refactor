from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request, Response

from ..models.itinerary import MemberEdit, SectionsEdit
from ..models.navigation import Member
from ..models.collaboration import EditorChange, EditorGrant, EditorGrantRequest
from ..models.itinerary import (
    AccessibleTrip, Activity, ActivityDraft, ActivityEdit, ConfirmDelete, DayEdit, DaysEdit, FirstActivity, ItineraryColumnsEdit, ItineraryImport, ItineraryPreferences, ListedTrip, Trip, TripAccess, TripDraft,
)
from ..models.session import ShareLink
from ..models.workspace import BuiltinColumnKind, CustomSectionEdit, EntryEdit
from ..services.collaboration import CollaborationService
from ..services.itinerary import ItineraryService
from ..utils.calendar import IsoDate
from .session import SignedIn, User

router = APIRouter(prefix="/api")
TripDay = UUID | IsoDate


def service_for(request: Request) -> ItineraryService:
    return request.app.state.itinerary


def collaboration_for(request: Request) -> CollaborationService:
    return request.app.state.collaboration


Service = Annotated[ItineraryService, Depends(service_for)]
Collaborate = Annotated[CollaborationService, Depends(collaboration_for)]


def describe_access(trip: Trip, access: TripAccess) -> AccessibleTrip:
    return AccessibleTrip(**trip.model_dump(), access=access)


@router.get("/health")
def get_health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/trips")
def list_trips(service: Service, collaboration: Collaborate, user: SignedIn) -> list[ListedTrip]:
    collaboration.activate(user)
    return service.list_trips(user.id)


@router.post("/trips", status_code=201)
def create_trip(body: TripDraft, service: Service, user: SignedIn) -> AccessibleTrip:
    return describe_access(service.create_trip(body, user.id), "owner")


@router.delete("/trips/{trip_id}", status_code=204)
def delete_trip(trip_id: UUID, body: ConfirmDelete, service: Service, user: SignedIn) -> Response:
    service.delete_trip(trip_id, user.id, body.expected_revision)
    return Response(status_code=204)


@router.get("/trips/{trip_id}")
def get_trip(
    trip_id: UUID, service: Service, collaboration: Collaborate, user: User,
    view_key: Annotated[str | None, Header(alias="X-Trip-View-Key")] = None,
) -> AccessibleTrip:
    collaboration.activate(user, trip_id)
    role, trip = service.accessible(trip_id, user.id if user else None, view_key)
    return describe_access(trip, role)


@router.post("/trips/{trip_id}/members", status_code=201)
def add_member(trip_id: UUID, body: MemberEdit, service: Service, user: SignedIn) -> Member:
    return service.save_member(trip_id, user.id, body)


@router.put("/trips/{trip_id}/members/{member_id}")
def edit_member(trip_id: UUID, member_id: UUID, body: MemberEdit, service: Service, user: SignedIn) -> Member:
    return service.save_member(trip_id, user.id, body, member_id)


@router.delete("/trips/{trip_id}/members/{member_id}", status_code=204)
def delete_member(trip_id: UUID, member_id: UUID, body: ConfirmDelete, service: Service, user: SignedIn) -> Response:
    service.delete_member(trip_id, user.id, member_id, body.expected_revision)
    return Response(status_code=204)


@router.put("/trips/{trip_id}/sections")
def update_sections(trip_id: UUID, body: SectionsEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.update_sections(trip_id, user.id, body)
    role, trip = service.accessible(trip_id, user.id, None)
    return describe_access(trip, role)


def workspace_snapshot(trip_id: UUID, service: Service, user: SignedIn) -> AccessibleTrip:
    role, trip = service.accessible(trip_id, user.id, None)
    return describe_access(trip, role)


@router.post("/trips/{trip_id}/section-entries", status_code=201)
def add_section_entry(trip_id: UUID, body: EntryEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.save_section_entry(trip_id, user.id, body)
    return workspace_snapshot(trip_id, service, user)


@router.put("/trips/{trip_id}/section-entries/{entry_id}")
def edit_section_entry(trip_id: UUID, entry_id: UUID, body: EntryEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.save_section_entry(trip_id, user.id, body, entry_id)
    return workspace_snapshot(trip_id, service, user)


@router.delete("/trips/{trip_id}/section-entries/{entry_id}")
def delete_section_entry(trip_id: UUID, entry_id: UUID, body: ConfirmDelete, service: Service, user: SignedIn) -> AccessibleTrip:
    service.delete_section_entry(trip_id, user.id, body.expected_revision, entry_id)
    return workspace_snapshot(trip_id, service, user)


@router.post("/trips/{trip_id}/custom-sections", status_code=201)
def add_custom_section(trip_id: UUID, body: CustomSectionEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.save_custom_section(trip_id, user.id, body)
    return workspace_snapshot(trip_id, service, user)


@router.put("/trips/{trip_id}/custom-sections/{section_id}")
def edit_custom_section(trip_id: UUID, section_id: UUID, body: CustomSectionEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.save_custom_section(trip_id, user.id, body, section_id)
    return workspace_snapshot(trip_id, service, user)


@router.put("/trips/{trip_id}/section-columns/{kind}")
def update_section_columns(
    trip_id: UUID, kind: BuiltinColumnKind, body: ItineraryColumnsEdit, service: Service, user: SignedIn,
) -> AccessibleTrip:
    service.update_section_columns(trip_id, user.id, kind, body)
    return workspace_snapshot(trip_id, service, user)


@router.put("/trips/{trip_id}/columns")
def update_columns(trip_id: UUID, body: ItineraryColumnsEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.update_columns(trip_id, user.id, body)
    role, trip = service.accessible(trip_id, user.id, None)
    return describe_access(trip, role)


@router.put("/trips/{trip_id}/settings")
def update_settings(trip_id: UUID, body: ItineraryPreferences, service: Service, user: SignedIn) -> AccessibleTrip:
    service.update_preferences(trip_id, user.id, body)
    role, trip = service.accessible(trip_id, user.id, None)
    return describe_access(trip, role)


@router.post("/trips/{trip_id}/days", status_code=201)
def add_day(trip_id: UUID, body: DayEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.add_day(trip_id, user.id, body)
    role, trip = service.accessible(trip_id, user.id, None)
    return describe_access(trip, role)


@router.put("/trips/{trip_id}/days")
def save_days(trip_id: UUID, body: DaysEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.save_days(trip_id, user.id, body)
    role, trip = service.accessible(trip_id, user.id, None)
    return describe_access(trip, role)


@router.post("/trips/{trip_id}/activities", status_code=201)
def create_first_activity(trip_id: UUID, body: FirstActivity, service: Service, user: SignedIn) -> AccessibleTrip:
    service.create_first_activity(trip_id, body, user.id)
    role, trip = service.accessible(trip_id, user.id, None)
    return describe_access(trip, role)


@router.delete("/trips/{trip_id}/days/{day}/activities/{activity_id}", status_code=204)
def delete_activity(
    trip_id: UUID, day: TripDay, activity_id: UUID, body: ConfirmDelete, service: Service, user: SignedIn,
) -> Response:
    service.delete_activity(trip_id, day, activity_id, body.expected_revision, user.id)
    return Response(status_code=204)


@router.post("/trips/{trip_id}/days/{day}/activities", status_code=201)
def create_activity(trip_id: UUID, day: TripDay, body: ActivityDraft, service: Service, user: SignedIn) -> Activity:
    service.require_editor(trip_id, user.id)
    return service.create_activity(trip_id, day, body, user.id)


@router.put("/trips/{trip_id}/days/{day}/activities/{activity_id}")
def edit_activity(
    trip_id: UUID, day: TripDay, activity_id: UUID, body: ActivityEdit, service: Service, user: SignedIn
) -> Activity:
    service.require_editor(trip_id, user.id)
    return service.edit_activity(trip_id, day, activity_id, body, user.id)


@router.post("/trips/{trip_id}/share-link")
def rotate_share_link(trip_id: UUID, service: Service, user: SignedIn) -> ShareLink:
    return ShareLink(key=service.rotate_share_key(trip_id, user.id))


@router.get("/trips/{trip_id}/editors", response_model_exclude_none=True)
def list_editors(trip_id: UUID, collaboration: Collaborate, user: SignedIn) -> list[EditorGrant]:
    return collaboration.list_grants(trip_id, user)


@router.post("/trips/{trip_id}/editors", response_model_exclude_none=True)
def grant_editor(trip_id: UUID, body: EditorGrantRequest, collaboration: Collaborate, user: SignedIn) -> list[EditorGrant]:
    return collaboration.change(trip_id, user, body.email, revoke=False,
                                with_roster="roster_member_id" in body.model_fields_set, member_id=body.roster_member_id)


@router.delete("/trips/{trip_id}/editors", response_model_exclude_none=True)
def revoke_editor(trip_id: UUID, body: EditorChange, collaboration: Collaborate, user: SignedIn) -> list[EditorGrant]:
    return collaboration.change(trip_id, user, body.email, revoke=True)


@router.post("/trips/{trip_id}/itinerary-import")
def import_itinerary(trip_id: UUID, body: ItineraryImport, service: Service, user: SignedIn) -> AccessibleTrip:
    service.require_editor(trip_id, user.id)
    service.import_activities(trip_id, body, user.id)
    role, trip = service.accessible(trip_id, user.id, None)
    return describe_access(trip, role)
