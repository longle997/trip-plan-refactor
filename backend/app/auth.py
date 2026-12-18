"""Verify each user token with Supabase Auth; never trust decoded JWT claims.

The injected HTTP client may be shared, but each request supplies its own
credentials in request-local headers.  The return value is the authenticated
Supabase user ID, or None when the request has no Authorization header.
"""

import re
from uuid import UUID

import httpx
from fastapi import HTTPException

_BEARER = re.compile(r"Bearer ([A-Za-z0-9._~+/\-]+={0,})\Z", re.IGNORECASE)


def _unauthorized():
    return HTTPException(status_code=401, detail="Invalid authentication credentials", headers={"WWW-Authenticate": "Bearer"})


def _unavailable():
    return HTTPException(status_code=503, detail="Authentication service unavailable")


async def authenticate(authorization: str | None, *, supabase_url: str, publishable_key: str, client: httpx.AsyncClient) -> UUID | None:
    if authorization is None:
        return None
    if len(authorization) > 16384:
        raise _unauthorized()
    match = _BEARER.fullmatch(authorization)
    if not match:
        raise _unauthorized()
    if not supabase_url or not publishable_key:
        raise _unavailable()
    try:
        response = await client.get(
            f"{supabase_url.rstrip('/')}/auth/v1/user",
            headers={"apikey": publishable_key, "Authorization": f"Bearer {match.group(1)}"},
            timeout=5.0,
            follow_redirects=False,
        )
    except (httpx.RequestError, httpx.InvalidURL):
        raise _unavailable() from None
    if response.status_code in (400, 401, 403):
        raise _unauthorized()
    if response.status_code != 200:
        raise _unavailable()
    try:
        user = response.json()
        identity = UUID(user["id"])
    except (ValueError, TypeError, KeyError):
        raise _unavailable() from None
    if not user.get("email_confirmed_at"):
        raise _unauthorized()
    return identity
