from uuid import UUID

from fastapi import APIRouter

from ..models.itinerary import AccessibleTrip
from ..models.polls import BallotCast, PollDelete, PollEdit
from .itinerary import Service, workspace_snapshot
from .session import SignedIn

router = APIRouter(prefix="/api/trips/{trip_id}/polls")


@router.post("", status_code=201)
def add_poll(trip_id: UUID, draft: PollEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.save_poll(trip_id, user.id, draft)
    return workspace_snapshot(trip_id, service, user)


@router.put("/{poll_id}")
def edit_poll(
    trip_id: UUID, poll_id: UUID, draft: PollEdit, service: Service, user: SignedIn,
) -> AccessibleTrip:
    service.save_poll(trip_id, user.id, draft, poll_id)
    return workspace_snapshot(trip_id, service, user)


@router.delete("/{poll_id}")
def delete_poll(
    trip_id: UUID, poll_id: UUID, draft: PollDelete, service: Service, user: SignedIn,
) -> AccessibleTrip:
    service.delete_poll(trip_id, user.id, poll_id, draft.expected_revision)
    return workspace_snapshot(trip_id, service, user)


@router.post("/{poll_id}/ballot")
def cast_ballot(
    trip_id: UUID, poll_id: UUID, draft: BallotCast, service: Service, user: SignedIn,
) -> AccessibleTrip:
    service.cast_poll_ballot(trip_id, user.id, poll_id, draft)
    return workspace_snapshot(trip_id, service, user)


@router.delete("/{poll_id}/ballots/{member_id}")
def reset_ballot(
    trip_id: UUID, poll_id: UUID, member_id: UUID, draft: PollDelete, service: Service, user: SignedIn,
) -> AccessibleTrip:
    service.reset_poll_ballot(trip_id, user.id, poll_id, member_id, draft.expected_revision)
    return workspace_snapshot(trip_id, service, user)
