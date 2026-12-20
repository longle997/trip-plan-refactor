"""Guarded metadata and image reads. Attachment IDs are not capabilities."""
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request, Response

from ..models.attachments import AttachmentMetadata
from ..services.attachments import AttachmentService
from .itinerary import Collaborate
from .session import User

router = APIRouter(prefix="/api/trips/{trip_id}/attachments")
ViewKey = Annotated[str | None, Header(alias="X-Trip-View-Key")]


def attachments_for(request: Request) -> AttachmentService:
    return request.app.state.attachments


Service = Annotated[AttachmentService, Depends(attachments_for)]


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
