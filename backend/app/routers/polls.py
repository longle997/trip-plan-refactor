"""Poll management and authenticated ballot endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException

from ..dependencies import current_user, perform, require_user, revision, store

router = APIRouter()


# A share key grants only ballot submission, never general trip mutation.
@router.post('/trips/{trip_id}/polls')
async def create_poll(
    trip_id: UUID,
    body: dict,
    user=Depends(current_user),
    if_match: str | None = Header(default=None, alias='If-Match'),
    db=Depends(store),
):
    from ..polls import mutate

    require_user(user)
    return await perform(
        mutate, db, 'create', trip_id, user, revision(if_match), None, body
    )


@router.patch('/trips/{trip_id}/polls/{poll_id}')
async def update_poll(
    trip_id: UUID,
    poll_id: UUID,
    body: dict,
    user=Depends(current_user),
    if_match: str | None = Header(default=None, alias='If-Match'),
    db=Depends(store),
):
    from ..polls import mutate

    require_user(user)
    return await perform(
        mutate, db, 'update', trip_id, user, revision(if_match), poll_id, body
    )


@router.delete('/trips/{trip_id}/polls/{poll_id}')
async def delete_poll(
    trip_id: UUID,
    poll_id: UUID,
    user=Depends(current_user),
    if_match: str | None = Header(default=None, alias='If-Match'),
    db=Depends(store),
):
    from ..polls import mutate

    require_user(user)
    return await perform(
        mutate, db, 'delete', trip_id, user, revision(if_match), poll_id
    )


@router.post('/trips/{trip_id}/polls/{poll_id}/ballots')
async def cast_ballot(
    trip_id: UUID,
    poll_id: UUID,
    body: dict,
    user=Depends(current_user),
    view_key: str | None = Header(default=None, alias='X-Trip-View-Key'),
    db=Depends(store),
):
    from ..polls import mutate

    require_user(user)
    if set(body) != {'optionId'}:
        raise HTTPException(400, 'Invalid ballot')
    return await perform(mutate, db, 'vote', trip_id, user, None, poll_id, body)


@router.delete('/trips/{trip_id}/polls/{poll_id}/ballots/{member_id}')
async def reset_ballot(
    trip_id: UUID,
    poll_id: UUID,
    member_id: UUID,
    user=Depends(current_user),
    if_match: str | None = Header(default=None, alias='If-Match'),
    db=Depends(store),
):
    from ..polls import mutate

    require_user(user)
    return await perform(
        mutate, db, 'reset', trip_id, user, revision(if_match), poll_id, None, member_id
    )
