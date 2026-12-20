from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..models.collaboration import Principal
from ..models.session import SessionStatus

router = APIRouter(prefix="/api")
bearer = HTTPBearer(auto_error=False)


def current_user(request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]) -> Principal | None:
    return request.app.state.identity.principal(credentials.credentials if credentials else None)


User = Annotated[Principal | None, Depends(current_user)]


def require_user(user: User) -> Principal:
    if user is None:
        raise HTTPException(status_code=401, detail="Sign in with a verified account.")
    return user


SignedIn = Annotated[Principal, Depends(require_user)]


@router.get("/session")
def get_session(user: User) -> SessionStatus:
    return SessionStatus(signed_in=user is not None)
