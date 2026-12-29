"""Guarded metadata and image reads. Attachment IDs are not capabilities."""
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response

from ..models.attachments import AttachmentMetadata
from ..models.itinerary import ConfirmDelete
from ..services.attachments import AttachmentService
from ..services.itinerary import ItineraryService
from .itinerary import Collaborate, service_for
from .session import User

router = APIRouter(prefix="/api/trips/{trip_id}/attachments")
ViewKey = Annotated[str | None, Header(alias="X-Trip-View-Key")]


def attachments_for(request: Request) -> AttachmentService:
    return request.app.state.attachments


Service = Annotated[AttachmentService, Depends(attachments_for)]
Itinerary = Annotated[ItineraryService, Depends(service_for)]


@router.get("", response_model_exclude_none=True)
def list_attachments(
    trip_id: UUID, service: Service, collaboration: Collaborate, user: User,
    response: Response, view_key: ViewKey = None,
) -> list[AttachmentMetadata]:
    collaboration.activate(user, trip_id)
    result = service.list_attachments(trip_id, user.id if user else None, view_key)
    response.headers["Cache-Control"] = "private, no-store"
    return result


@router.get("/{attachment_id}")
def read_attachment(
    trip_id: UUID, attachment_id: UUID, service: Service, collaboration: Collaborate,
    user: User, view_key: ViewKey = None,
) -> Response:
    collaboration.activate(user, trip_id)
    mime, data = service.read_attachment(trip_id, attachment_id, user.id if user else None, view_key)
    return Response(data, media_type=mime, headers={
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    })


@router.delete("/{attachment_id}", status_code=204)
def delete_attachment(
    trip_id: UUID, attachment_id: UUID, body: ConfirmDelete, itinerary: Itinerary,
    collaboration: Collaborate, user: User,
) -> Response:
    collaboration.activate(user, trip_id)
    if user is None:
        raise HTTPException(status_code=403, detail="Viewers cannot delete attachments.")
    itinerary.delete_attachment(trip_id, user.id, body.expected_revision, attachment_id)
    return Response(status_code=204)
