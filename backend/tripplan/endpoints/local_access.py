from ipaddress import ip_address
from urllib.parse import urlsplit

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

_LOOPBACK_ORIGINS = {"localhost", "127.0.0.1", "::1"}
_SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


class LocalApiAccess:
    """Mark API replies non-cacheable and guard the local demo at the HTTP boundary."""

    def __init__(self, app: ASGIApp, frontend_origin: str):
        self.app = app
        self.frontend_origin = frontend_origin

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def no_cache(message: Message) -> None:
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message)["Cache-Control"] = "no-store"
            await send(message)

        origin = Headers(scope=scope).get("origin")
        foreign_write = (
            scope["method"] not in _SAFE_METHODS
            and origin is not None
            and origin != self.frontend_origin
        )
        if not _is_local_peer(scope.get("client")) or foreign_write:
            response = JSONResponse({"detail": "Local requests only."}, status_code=403)
            await response(scope, receive, no_cache)
            return

        await self.app(scope, receive, no_cache if scope["path"].startswith("/api/") else send)


def _is_local_peer(client: tuple[str, int] | None) -> bool:
    try:
        return client is not None and ip_address(client[0]).is_loopback
    except ValueError:
        return False


def validate_frontend_origin(origin: str) -> str:
    try:
        url = urlsplit(origin)
        if (
            url.scheme in {"http", "https"}
            and url.hostname in _LOOPBACK_ORIGINS
            and url.username is None
            and (url.port is None or url.port > 0)
            and origin == f"{url.scheme}://{url.netloc}"
        ):
            return origin
    except ValueError:
        pass
    raise ValueError("TRIPPLAN_FRONTEND_ORIGIN must be one exact loopback origin.")
