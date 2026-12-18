"""Trip membership, pending invitations, and share-link endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, Response
from pydantic import BaseModel, Field

from ..dependencies import current_user, perform, require_user, revision, store
from ..membership import update_membership

router = APIRouter()


class MembershipChange(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    remove: bool = False
    person_id: UUID | None = None


@router.post('/trips/{trip_id}/members')
async def change_membership(
    trip_id: UUID,
    body: MembershipChange,
    user=Depends(current_user),
    if_match: str | None = Header(default=None, alias='If-Match'),
    db=Depends(store),
):
    require_user(user)
    return await perform(
        update_membership,
        db,
        trip_id,
        user,
        revision(if_match),
        body.email,
        body.remove,
        body.person_id,
    )


@router.get('/trips/{trip_id}/share/validate', status_code=204)
async def validate_share(
    trip_id: UUID,
    view_key: str | None = Header(default=None, alias='X-Trip-View-Key'),
    db=Depends(store),
):
    await perform(db.verify_view_key, trip_id, view_key)
    return Response(status_code=204)


@router.post('/trips/{trip_id}/share/rotate')
async def rotate_share(
    trip_id: UUID,
    user=Depends(current_user),
    if_match: str | None = Header(default=None, alias='If-Match'),
    db=Depends(store),
):
    require_user(user)
    return await perform(db.rotate_share, trip_id, user, revision(if_match))
