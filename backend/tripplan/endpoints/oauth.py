from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse

from ..models.agent import AgentError, ConsentRequest
from .session import SignedIn

router = APIRouter()


@router.get("/oauth/jwks")
def jwks(request: Request):
    return request.app.state.oauth.jwks()


@router.get("/oauth/authorize")
def authorize(request: Request):
    try:
        target = request.app.state.oauth.authorize_redirect(dict(request.query_params))
    except AgentError as error:
        return JSONResponse({"error": "invalid_request", "error_description": error.detail}, status_code=400)
    return RedirectResponse(target, status_code=302)


@router.post("/oauth/register")
async def register(request: Request):
    try:
        body = await request.json()
    except Exception:
        body = {}
    try:
        return request.app.state.oauth.register_client(body if isinstance(body, dict) else {})
    except AgentError as error:
        return JSONResponse({"error": "invalid_redirect_uri", "error_description": error.detail}, status_code=400)


@router.post("/oauth/token")
async def token(request: Request):
    content_type = (request.headers.get("content-type") or "").split(";", 1)[0].strip().lower()
    if content_type == "application/json":
        raw = await request.json()
        form = {str(key): str(value) for key, value in raw.items()} if isinstance(raw, dict) else {}
    else:
        from urllib.parse import parse_qs
        parsed = parse_qs((await request.body()).decode(), keep_blank_values=True)
        form = {key: values[-1] for key, values in parsed.items()}
    try:
        return request.app.state.oauth.exchange_token(form)
    except AgentError as error:
        return JSONResponse({"error": "invalid_grant", "error_description": error.detail}, status_code=400)


@router.post("/api/oauth/consent")
def consent(body: ConsentRequest, request: Request, user: SignedIn):
    try:
        return {"redirect": request.app.state.oauth.issue_redirect(user, body)}
    except AgentError as error:
        raise HTTPException(status_code=400, detail=error.detail) from error
