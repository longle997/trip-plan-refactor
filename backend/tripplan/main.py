from contextlib import asynccontextmanager
from os import environ
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .endpoints.itinerary import router as itinerary_router
from .endpoints.session import router as session_router
from .endpoints.local_access import LocalApiAccess, validate_frontend_origin
from .repositories.itinerary import SqliteItineraryRepository
from .repositories.session import SqliteSessions
from .services.itinerary import InvalidImport, ItineraryService, NotFound, StaleImportPreview
from .services.session import LocalSessionService


def create_app(database_path: Path | None = None) -> FastAPI:
    repository = SqliteItineraryRepository(
        database_path if database_path is not None
        else Path(environ.get("TRIPPLAN_DB_PATH", ".local/tripplan.sqlite3"))
    )

    sessions = SqliteSessions(repository.db)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        repository.initialize()
        sessions.initialize()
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

    @app.exception_handler(StaleImportPreview)
    async def handle_stale_preview(_request: Request, error: StaleImportPreview) -> JSONResponse:
        return JSONResponse({"detail": str(error)}, status_code=409)

    app.include_router(itinerary_router)
    app.include_router(session_router)
    return app
