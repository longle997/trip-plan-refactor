from json import JSONDecodeError

from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse

from ..services.mcp_protocol import dispatch

router = APIRouter()


def _bearer(request: Request) -> str | None:
    header = request.headers.get("authorization") or ""
    if header.lower().startswith("bearer "):
        return header[7:].strip() or None
    return None


@router.get("/.well-known/oauth-protected-resource")
def protected_resource(request: Request):
    return request.app.state.oauth.protected_resource_metadata()


@router.get("/.well-known/oauth-authorization-server")
def authorization_server(request: Request):
    return request.app.state.oauth.authorization_server_metadata()


@router.post("/mcp")
async def mcp_endpoint(request: Request):
    oauth = request.app.state.oauth
    try:
        body = await request.json()
    except (JSONDecodeError, ValueError):
        return JSONResponse({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}, status_code=400)
    user = oauth.principal(_bearer(request))
    status, payload, challenge = await dispatch(
        body, request.app.state.agent, user, request.app.state.maps_client,
    )
    if payload is None:
        return Response(status_code=202)
    headers = {}
    if challenge:
        headers["WWW-Authenticate"] = oauth.www_authenticate()
    return JSONResponse(payload, status_code=status, headers=headers)


@router.get("/mcp")
def mcp_get():
    return Response(status_code=405, headers={"Allow": "POST"})
