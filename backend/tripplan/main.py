from contextlib import asynccontextmanager
from os import environ
from typing import Protocol
from urllib.parse import urlsplit

import httpx

from fastapi import FastAPI, Request
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .endpoints.agent import router as agent_router
from .endpoints.attachments import router as attachments_router
from .endpoints.finance import router as finance_router
from .endpoints.itinerary import router as itinerary_router
from .endpoints.maps import router as maps_router
from .endpoints.mcp import router as mcp_router
from .endpoints.oauth import router as oauth_router
from .endpoints.polls import router as polls_router
from .endpoints.session import router as session_router
from .endpoints.workbook import router as workbook_router
from .endpoints.access import ApiAccess, is_loopback_origin, validate_frontend_origin
from .migrate import require_current
from .models.attachments import InvalidManualPhoto
from .models.collaboration import Principal
from .models.workspace_values import InvalidWorkspace
from .repositories.attachments import AttachmentRepository
from .repositories.collaboration import AccessDenied, CollaborationRepository
from .repositories.database import PostgresDatabase, database_url
from .repositories.finance import InvalidFinance
from .repositories.itinerary import InvalidDay, MissingDay, PostgresItineraryRepository, RevisionConflict
from .repositories.itinerary_columns import InvalidColumn
from .repositories.polls import DuplicateBallot, InvalidPoll
from .repositories.workbook import WorkbookImportError
from .services.agent import AgentService
from .services.attachments import AttachmentService
from .services.collaboration import CollaborationService, InvalidEditor
from .services.itinerary import InvalidImport, ItineraryService, NotFound
from .services.mcp_oauth import McpOAuth
from .services.supabase_identity import AuthUnavailable, configured_identity


class Identity(Protocol):
    def principal(self, token: str | None) -> Principal | None: ...


def create_app(dsn: str | None = None, *, identity: Identity | None = None) -> FastAPI:
    db = PostgresDatabase(dsn if dsn is not None else database_url())
    repository = PostgresItineraryRepository(db)
    frontend_origin = validate_frontend_origin(
        environ.get("TRIPPLAN_FRONTEND_ORIGIN", "http://127.0.0.1:5173")
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        require_current(db)
        app.state.attachments = AttachmentService(AttachmentRepository(db))
        app.state.itinerary = ItineraryService(repository)
        app.state.collaboration = CollaborationService(CollaborationRepository(db))
        app.state.agent = AgentService(db, frontend_origin)
        app.state.oauth = McpOAuth(frontend_origin)
        async with httpx.AsyncClient(timeout=8, follow_redirects=False, trust_env=False) as maps:
            app.state.maps_client = maps
            with httpx.Client(timeout=5, follow_redirects=False, trust_env=False) as client:
                app.state.identity = identity if identity is not None else configured_identity(client)
                yield

    app = FastAPI(title="TripPlan", lifespan=lifespan)
    app.state.frontend_origin = frontend_origin
    app.add_middleware(ApiAccess, frontend_origin=frontend_origin)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=(
        ["127.0.0.1", "localhost"] if is_loopback_origin(frontend_origin)
        else [urlsplit(frontend_origin).hostname]
    ))

    @app.exception_handler(AuthUnavailable)
    async def handle_auth_unavailable(_request: Request, _error: AuthUnavailable) -> JSONResponse:
        return JSONResponse({"detail": "Authentication is temporarily unavailable."}, status_code=503)

    @app.exception_handler(AccessDenied)
    async def handle_private_not_found(_request: Request, _error: AccessDenied) -> JSONResponse:
        return JSONResponse({"detail": "Trip not found."}, status_code=404)

    @app.exception_handler(MissingDay)
    async def handle_missing_day(_request: Request, _error: MissingDay) -> JSONResponse:
        return JSONResponse({"detail": "Trip day not found."}, status_code=404)

    @app.exception_handler(NotFound)
    async def handle_not_found(_request: Request, error: NotFound) -> JSONResponse:
        return JSONResponse({"detail": str(error)}, status_code=404)

    @app.exception_handler(InvalidEditor)
    @app.exception_handler(InvalidImport)
    @app.exception_handler(InvalidDay)
    @app.exception_handler(InvalidColumn)
    @app.exception_handler(InvalidWorkspace)
    @app.exception_handler(InvalidFinance)
    @app.exception_handler(InvalidPoll)
    @app.exception_handler(InvalidManualPhoto)
    async def handle_invalid_import(_request: Request, error: InvalidImport | InvalidDay | InvalidEditor | InvalidColumn | InvalidWorkspace | InvalidFinance | InvalidPoll | InvalidManualPhoto) -> JSONResponse:
        return JSONResponse({"detail": str(error)}, status_code=422)

    @app.exception_handler(RequestValidationError)
    async def handle_request_validation(request: Request, error: RequestValidationError) -> JSONResponse:
        route = request.scope.get("route")
        if getattr(route, "path", None) not in {
            "/api/trips/{trip_id}/workbook-import", "/api/trips/{trip_id}/expenses",
            "/api/trips/{trip_id}/expenses/{expense_id}", "/api/trips/{trip_id}/section-entries",
            "/api/trips/{trip_id}/section-entries/{entry_id}",
        }:
            return await request_validation_exception_handler(request, error)
        detail = [{"loc": item["loc"], "type": item["type"]} for item in error.errors()]
        return JSONResponse({"detail": detail}, status_code=422)

    @app.exception_handler(WorkbookImportError)
    async def handle_workbook_error(_request: Request, error: WorkbookImportError) -> JSONResponse:
        return JSONResponse(
            {"detail": {"sheet": error.sheet, "row": error.row, "code": error.code, "message": str(error)}},
            status_code=422,
        )

    @app.exception_handler(RevisionConflict)
    @app.exception_handler(DuplicateBallot)
    async def handle_stale_revision(_request: Request, error: RevisionConflict | DuplicateBallot) -> JSONResponse:
        return JSONResponse({"detail": str(error)}, status_code=409)

    app.include_router(itinerary_router)
    app.include_router(maps_router)
    app.include_router(finance_router)
    app.include_router(polls_router)
    app.include_router(session_router)
    app.include_router(workbook_router)
    app.include_router(attachments_router)
    app.include_router(agent_router)
    app.include_router(mcp_router)
    app.include_router(oauth_router)
    return app
