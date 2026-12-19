from contextlib import asynccontextmanager
from os import environ

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .endpoints.itinerary import router as itinerary_router
from .endpoints.session import router as session_router
from .endpoints.local_access import LocalApiAccess, validate_frontend_origin
from .migrate import require_current
from .repositories.database import PostgresDatabase, database_url
from .repositories.itinerary import PostgresItineraryRepository, RevisionConflict
from .repositories.session import PostgresSessions
from .services.itinerary import InvalidImport, ItineraryService, NotFound
from .services.session import LocalSessionService


def create_app(dsn: str | None = None) -> FastAPI:
    db = PostgresDatabase(dsn if dsn is not None else database_url())
    repository = PostgresItineraryRepository(db)
    sessions = PostgresSessions(db)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        require_current(db)
        app.state.itinerary = ItineraryService(repository)
        app.state.local_session = LocalSessionService(sessions)
        yield

    app = FastAPI(title="TripPlan — local rewrite", lifespan=lifespan)
    frontend_origin = validate_frontend_origin(
        environ.get("TRIPPLAN_FRONTEND_ORIGIN", "http://127.0.0.1:5173")
    )
    app.add_middleware(LocalApiAccess, frontend_origin=frontend_origin)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])

    @app.exception_handler(NotFound)
    async def handle_not_found(_request: Request, error: NotFound) -> JSONResponse:
        return JSONResponse({"detail": str(error)}, status_code=404)

    @app.exception_handler(InvalidImport)
    async def handle_invalid_import(_request: Request, error: InvalidImport) -> JSONResponse:
        return JSONResponse({"detail": str(error)}, status_code=422)

    @app.exception_handler(RevisionConflict)
    async def handle_stale_revision(_request: Request, error: RevisionConflict) -> JSONResponse:
        return JSONResponse({"detail": str(error)}, status_code=409)

    app.include_router(itinerary_router)
    app.include_router(session_router)
    return app
