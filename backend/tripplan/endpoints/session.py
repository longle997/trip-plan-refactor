from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response

from ..models.session import SessionStatus
from ..services.session import LocalSessionService, SESSION_SECONDS

router = APIRouter(prefix="/api")
COOKIE_NAME = "tripplan_session"
CookieToken = Annotated[str | None, Cookie(alias=COOKIE_NAME)]


def session_service_for(request: Request) -> LocalSessionService:
    return request.app.state.local_session


SessionService = Annotated[LocalSessionService, Depends(session_service_for)]


def is_signed_in(service: SessionService, token: CookieToken = None) -> bool:
    return service.signed_in(token)


def require_owner(owner: Annotated[bool, Depends(is_signed_in)]) -> None:
    if not owner:
        raise HTTPException(status_code=401, detail="Sign in to the local demo first.")


@router.get("/session")
def get_session(service: SessionService, token: CookieToken = None) -> SessionStatus:
    return SessionStatus(signed_in=service.signed_in(token))


@router.post("/session")
def create_session(
    response: Response, service: SessionService, token: CookieToken = None
) -> SessionStatus:
    response.set_cookie(
        COOKIE_NAME, service.sign_in(token), max_age=SESSION_SECONDS,
        path="/api", httponly=True, samesite="strict",
    )
    return SessionStatus(signed_in=True)


@router.delete("/session")
def delete_session(
    response: Response, service: SessionService, token: CookieToken = None
) -> SessionStatus:
    service.sign_out(token)
    response.delete_cookie(COOKIE_NAME, path="/api", httponly=True, samesite="strict")
    return SessionStatus(signed_in=False)
