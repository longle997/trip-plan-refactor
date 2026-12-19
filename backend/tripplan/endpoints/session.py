from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..models.session import SessionStatus

router = APIRouter(prefix="/api")
bearer = HTTPBearer(auto_error=False)


def current_user(request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]) -> UUID | None:
    return request.app.state.identity.user_id(credentials.credentials if credentials else None)


User = Annotated[UUID | None, Depends(current_user)]


def require_user(user: User) -> UUID:
    if user is None:
        raise HTTPException(status_code=401, detail="Sign in with a verified account.")
    return user


SignedIn = Annotated[UUID, Depends(require_user)]


@router.get("/session")
def get_session(user: User) -> SessionStatus:
    return SessionStatus(signed_in=user is not None)
