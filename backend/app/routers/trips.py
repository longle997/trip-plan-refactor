"""Trip list, creation, and revision-checked content endpoints."""

from datetime import date as Date
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Response
from pydantic import BaseModel, Field, field_validator

from ..dependencies import current_user, perform, require_user, revision, store
from ..membership import activate_pending

router = APIRouter()


class TripCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    mode: str
    date: Date | None = None

    @field_validator('title')
    @classmethod
    def trim_title(cls, value):
        value = value.strip()
        if not value:
            raise ValueError('Title is required')
        return value

    @field_validator('mode')
    @classmethod
    def valid_mode(cls, value):
        if value not in ('parts', 'hourly'):
            raise ValueError('Invalid schedule mode')
        return value

    @field_validator('date', mode='before')
    @classmethod
    def empty_date(cls, value):
        return None if value == '' else value


@router.post('/trips', status_code=201)
async def create_trip(body: TripCreate, user=Depends(current_user), db=Depends(store)):
    require_user(user)
    return await perform(
        db.create_trip,
        user,
        body.title,
        body.mode,
        body.date.isoformat() if body.date else None,
    )


@router.get('/trips')
async def list_trips(user=Depends(current_user), db=Depends(store)):
    require_user(user)
    return await perform(db.list_trips, user)


@router.get('/trips/{trip_id}')
async def get_trip(
    trip_id: UUID,
    user=Depends(current_user),
    view_key: str | None = Header(default=None, alias='X-Trip-View-Key'),
    db=Depends(store),
):
    if user is not None:
        await perform(activate_pending, db._connect, trip_id, user)
    return await perform(db.get_trip, trip_id, user, view_key)


@router.put('/trips/{trip_id}')
async def save_trip(
    trip_id: UUID,
    body: dict,
    user=Depends(current_user),
    if_match: str | None = Header(default=None, alias='If-Match'),
    db=Depends(store),
):
    require_user(user)
    return await perform(db.save_trip, trip_id, user, revision(if_match), body)


@router.delete('/trips/{trip_id}', status_code=204)
async def delete_trip(
    trip_id: UUID,
    user=Depends(current_user),
    if_match: str | None = Header(default=None, alias='If-Match'),
    db=Depends(store),
):
    require_user(user)
    await perform(db.delete_trip, trip_id, user, revision(if_match))
    return Response(status_code=204)
