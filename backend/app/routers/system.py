"""Liveness and the authenticated internal cleanup job."""

import os
import secrets

from fastapi import APIRouter, Header, HTTPException
from starlette.concurrency import run_in_threadpool

router = APIRouter()


@router.get('/internal/cleanup')
async def scheduled_cleanup(authorization: str | None = Header(default=None)):
    secret = os.getenv('CRON_SECRET', '')
    if not secret or not secrets.compare_digest(
        authorization or '', f'Bearer {secret}'
    ):
        raise HTTPException(401, 'Unauthorized')
    from ..cleanup import run_once

    await run_in_threadpool(run_once)
    return {'ok': True}


@router.get('/health')
def health():
    return {'status': 'ok'}
