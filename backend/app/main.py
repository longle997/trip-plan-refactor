"""TripPlan API composition and ASGI entry point."""

import logging
import os
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

# Kept importable here for existing consumers of dependency overrides.
from .dependencies import current_user as current_user
from .routers import access, assets, polls, system, trips

logger = logging.getLogger(__name__)


def _database_target_kind():
    try:
        host = (urlsplit(os.getenv('DATABASE_URL', '')).hostname or '').lower()
    except ValueError:
        return 'invalid'
    if host in ('localhost', '127.0.0.1', '::1'):
        return 'loopback'
    if host.endswith('.pooler.supabase.com'):
        return 'supabase-pooler'
    if host.startswith('db.') and host.endswith('.supabase.co'):
        return 'supabase-direct'
    return 'other-or-unconfigured'


def _failure_kind(error):
    # Do not log exception messages: drivers can include URLs and credentials.
    message = str(error).lower()
    if 'password authentication failed' in message:
        return 'database-authentication'
    if (
        'could not translate host name' in message
        or 'name or service not known' in message
    ):
        return 'database-dns'
    if (
        'network is unreachable' in message
        or 'connection refused' in message
        or 'connection timed out' in message
    ):
        return 'database-network'
    if 'permission denied' in message:
        return 'database-permission'
    return 'other'


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient() as client:
        with httpx.Client() as storage_client:
            app.state.auth_client = client
            app.state.storage_client = storage_client
            yield


async def prevent_caching(request: Request, call_next):
    try:
        response = await call_next(request)
    except Exception as error:
        logger.error(
            'Request failed: exception=%s category=%s database_target=%s',
            type(error).__name__,
            _failure_kind(error),
            _database_target_kind(),
        )
        response = JSONResponse(
            status_code=500, content={'detail': 'Internal server error'}
        )
    response.headers['Cache-Control'] = 'no-store'
    return response


def create_app() -> FastAPI:
    app = FastAPI(title='TripPlan API', lifespan=lifespan)
    origins = [
        value.strip()
        for value in os.getenv('CORS_ORIGINS', 'http://localhost:5173').split(',')
        if value.strip()
    ]
    if '*' in origins:
        raise RuntimeError('CORS_ORIGINS must contain explicit origins')
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
        allow_headers=[
            'Authorization',
            'Content-Type',
            'If-Match',
            'X-Trip-View-Key',
            'X-Trip-Upload-Ticket',
        ],
    )
    app.middleware('http')(prevent_caching)
    for module in (system, assets, trips, access, polls):
        app.include_router(module.router)
    return app


app = create_app()
