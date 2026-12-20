from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from fastapi.routing import APIRoute
from starlette.types import Message

from ..models.itinerary import AccessibleTrip
from ..models.workbook import WorkbookImport
from .itinerary import Service, workspace_snapshot
from .session import SignedIn

# 12 MB decoded images require 16 MB in JSON, in addition to workbook text.
_MAX_WORKBOOK_BODY_BYTES = 50_000_000


class BoundedWorkbookRoute(APIRoute):
    def get_route_handler(self):
        handle = super().get_route_handler()

        async def bounded(request: Request):
            content_length = request.headers.get("content-length")
            if content_length is not None:
                if not content_length.isascii() or not content_length.isdecimal() or len(content_length) > 20:
                    raise HTTPException(400, "Invalid Content-Length.")
                if int(content_length) > _MAX_WORKBOOK_BODY_BYTES:
                    raise HTTPException(413, "Workbook request is too large.")

            received = 0

            async def receive() -> Message:
                nonlocal received
                message = await request.receive()
                if message["type"] == "http.request":
                    received += len(message.get("body", b""))
                    if received > _MAX_WORKBOOK_BODY_BYTES:
                        raise HTTPException(413, "Workbook request is too large.")
                return message

            return await handle(Request(request.scope, receive))

        return bounded


router = APIRouter(prefix="/api/trips/{trip_id}", route_class=BoundedWorkbookRoute)


@router.post("/workbook-import")
def import_workbook(trip_id: UUID, draft: WorkbookImport, service: Service, user: SignedIn) -> AccessibleTrip:
    service.import_workbook(trip_id, draft, user.id)
    return workspace_snapshot(trip_id, service, user)
