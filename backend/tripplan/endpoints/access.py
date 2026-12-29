from ipaddress import ip_address
from urllib.parse import urlsplit

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

LOOPBACK_HOSTS = ("127.0.0.1", "localhost", "::1")
_SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


class ApiAccess:
    """Mark API replies non-cacheable and reject writes from other browser origins.

    A loopback frontend origin also limits callers to this machine. A public HTTPS
    origin means a hosted deployment, where callers arrive through the platform.
    """

    def __init__(self, app: ASGIApp, frontend_origin: str):
        self.app = app
        self.frontend_origin = frontend_origin
        self.local_only = is_loopback_origin(frontend_origin)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def no_cache(message: Message) -> None:
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message)["Cache-Control"] = "no-store"
            await send(message)

        origin = Headers(scope=scope).get("origin")
        path = scope.get("path") or ""
        foreign_write = (
            scope["method"] not in _SAFE_METHODS
            and origin is not None
            and origin != self.frontend_origin
            and not _plugin_write_path(path)
        )
        outside_machine = self.local_only and not _is_local_peer(scope.get("client"))
        if outside_machine or foreign_write:
            detail = "Local requests only." if self.local_only else "Requests from this origin are not allowed."
            response = JSONResponse({"detail": detail}, status_code=403)
            await response(scope, receive, no_cache)
            return

        await self.app(scope, receive, no_cache if scope["path"].startswith("/api/") else send)


_PLUGIN_WRITE_PATHS = {"/mcp", "/oauth/token", "/oauth/register"}


def _plugin_write_path(path: str) -> bool:
    return path in _PLUGIN_WRITE_PATHS or path.startswith("/.well-known/")


def _is_local_peer(client: tuple[str, int] | None) -> bool:
    try:
        return client is not None and ip_address(client[0]).is_loopback
    except ValueError:
        return False


def is_loopback_origin(origin: str) -> bool:
    return urlsplit(origin).hostname in LOOPBACK_HOSTS


def validate_frontend_origin(origin: str) -> str:
    """Accept one loopback origin, or one public HTTPS origin for a hosted deployment."""
    try:
        url = urlsplit(origin)
        host = url.hostname
        if (
            host is not None
            and (url.scheme == "https" or (url.scheme == "http" and host in LOOPBACK_HOSTS))
            and url.username is None
            and (url.port is None or url.port > 0)
            and origin == f"{url.scheme}://{url.netloc}"
            and origin == origin.lower()
            and "*" not in host
            and url.port != (443 if url.scheme == "https" else 80)
        ):
            return origin
    except ValueError:
        pass
    raise ValueError(
        "TRIPPLAN_FRONTEND_ORIGIN must be one exact origin such as https://example.vercel.app "
        "(lower case, no path or trailing slash). Plain http is allowed only for loopback."
    )
