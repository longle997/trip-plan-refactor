"""Authorized private image reads and the staged upload protocol."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel

from ..dependencies import current_user, image_store, perform, require_user
from ..storage import MAX_IMAGE_BYTES

router = APIRouter()


class UploadInit(BaseModel):
    name: str
    type: str
    size: int


@router.post('/trips/{trip_id}/uploads')
async def init_upload(
    trip_id: UUID,
    body: UploadInit,
    user=Depends(current_user),
    images=Depends(image_store),
):
    require_user(user)
    return await perform(
        images.initialize, trip_id, user, body.name, body.type, body.size
    )


@router.put('/trips/{trip_id}/uploads/{asset_id}/data')
async def upload_data(
    trip_id: UUID,
    asset_id: UUID,
    request: Request,
    ticket: str | None = Header(default=None, alias='X-Trip-Upload-Ticket'),
    images=Depends(image_store),
):
    if not ticket:
        raise HTTPException(401, 'Upload ticket required')
    chunks, total = [], 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > MAX_IMAGE_BYTES:
            raise HTTPException(413, 'Image is too large')
        chunks.append(chunk)
    return await perform(images.upload, trip_id, asset_id, ticket, b''.join(chunks))


@router.post('/trips/{trip_id}/uploads/{asset_id}/complete')
async def complete_upload(
    trip_id: UUID,
    asset_id: UUID,
    user=Depends(current_user),
    images=Depends(image_store),
):
    require_user(user)
    return await perform(images.complete, trip_id, asset_id, user)


@router.get('/trips/{trip_id}/assets/{asset_id}')
async def read_image(
    trip_id: UUID,
    asset_id: UUID,
    user=Depends(current_user),
    view_key: str | None = Header(default=None, alias='X-Trip-View-Key'),
    images=Depends(image_store),
):
    body, mime = await perform(images.read, trip_id, asset_id, user, view_key)
    return Response(
        body, media_type=mime, headers={'X-Content-Type-Options': 'nosniff'}
    )
