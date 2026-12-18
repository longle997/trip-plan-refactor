"""Shared API dependencies, revision parsing, and domain error mapping."""

import os
import re
from importlib import import_module

from fastapi import Depends, Header, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from .auth import authenticate
from .membership import InvalidMember
from .storage import StorageService, StorageUnavailable
from .trip_errors import (
    Forbidden,
    RevisionConflict,
    TripNotFound,
    UnsupportedTripContent,
)


async def current_user(
    request: Request, authorization: str | None = Header(default=None)
):
    return await authenticate(
        authorization,
        supabase_url=os.getenv('SUPABASE_URL', ''),
        publishable_key=os.getenv('SUPABASE_PUBLISHABLE_KEY', ''),
        client=request.app.state.auth_client,
    )


def store(request: Request):
    if hasattr(request.app.state, 'store'):
        return request.app.state.store
    url = os.getenv('DATABASE_URL')
    if not url:
        raise HTTPException(503, 'Database is not configured')
    try:
        import_module('psycopg')  # Preserve the early missing-driver error.
        from .store import TripStore
    except ImportError:
        raise HTTPException(503, 'Database driver is not installed') from None
    return TripStore.from_dsn(
        url, asset_url=lambda trip_id, asset_id: f'/trips/{trip_id}/assets/{asset_id}'
    )


def require_user(user):
    if user is None:
        raise HTTPException(
            401, 'Authentication required', headers={'WWW-Authenticate': 'Bearer'}
        )
    return user


def revision(value: str | None):
    if value is None:
        raise HTTPException(428, 'If-Match is required')
    if not re.fullmatch(r'"[1-9][0-9]{0,18}"', value):
        raise HTTPException(400, 'Invalid If-Match revision')
    parsed = int(value[1:-1])
    if parsed > 9223372036854775807:
        raise HTTPException(400, 'Invalid If-Match revision')
    return parsed


async def perform(call, *args):

    try:
        return await run_in_threadpool(call, *args)
    except TripNotFound:
        raise HTTPException(404, 'Trip unavailable') from None
    except Forbidden:
        raise HTTPException(403, 'Access denied') from None
    except RevisionConflict:
        raise HTTPException(409, 'Trip revision conflict') from None
    except UnsupportedTripContent:
        raise HTTPException(
            501, 'Trip content operations are not implemented'
        ) from None
    except InvalidMember:
        raise HTTPException(400, 'Invalid member email') from None
    except StorageUnavailable:
        raise HTTPException(503, 'Image storage unavailable') from None
    except (ValueError, TypeError, KeyError):
        raise HTTPException(422, 'Invalid trip data') from None
    except Exception as error:
        try:
            from psycopg import IntegrityError, DataError
        except ImportError:
            raise error
        if isinstance(error, (IntegrityError, DataError)):
            raise HTTPException(422, 'Invalid trip data') from None
        raise


def image_store(request: Request, db=Depends(store)):
    if hasattr(request.app.state, 'image_store'):
        return request.app.state.image_store
    required = [
        'SUPABASE_URL',
        'SUPABASE_SECRET_KEY',
        'SUPABASE_STORAGE_BUCKET',
        'API_PUBLIC_URL',
        'UPLOAD_TICKET_SECRET',
    ]
    if any(not os.getenv(key) for key in required):
        raise HTTPException(503, 'Image storage is not configured')
    try:
        return StorageService(
            db._connect,
            request.app.state.storage_client,
            supabase_url=os.environ['SUPABASE_URL'],
            service_key=os.environ['SUPABASE_SECRET_KEY'],
            bucket=os.environ['SUPABASE_STORAGE_BUCKET'],
            api_url=os.environ['API_PUBLIC_URL'],
            ticket_secret=os.environ['UPLOAD_TICKET_SECRET'].encode('utf-8'),
        )
    except ValueError:
        raise HTTPException(503, 'Image storage is not configured') from None
