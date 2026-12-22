"""Verify a bearer token with Supabase Auth on every protected request."""
from uuid import UUID

import httpx
import jwt

from ..models.collaboration import Principal, normalize_email


class AuthUnavailable(Exception):
    """The identity provider did not return a reliable answer."""


class SupabaseIdentity:
    def __init__(self, auth_url: str, public_key: str, client: httpx.Client):
        self.user_url = auth_url.rstrip("/") + "/user"
        self.public_key = public_key
        self.client = client

    def user_id(self, token: str | None) -> UUID | None:
        actor = self.principal(token)
        return actor.id if actor is not None else None

    def principal(self, token: str | None) -> Principal | None:
        if not token or len(token) > 8192 or not token.isascii() or any(c.isspace() for c in token):
            return None
        try:
            result = self.client.get(self.user_url, headers={
                "Authorization": f"Bearer {token}", "apikey": self.public_key,
            })
        except httpx.HTTPError:
            raise AuthUnavailable from None
        if result.status_code in (401, 403):
            return None
        if result.status_code != 200:
            raise AuthUnavailable
        try:
            user = result.json()
            if not isinstance(user, dict):
                raise AuthUnavailable
            if not user.get("email_confirmed_at") or user.get("is_anonymous") is True:
                return None
            user_id = UUID(user["id"])
            email = normalize_email(user["email"])
            # Supabase's /user has already authenticated this exact bearer token.
            # Read its claims only after the provider accepts it.
            claims = jwt.decode(token, options={"verify_signature": False})
            if claims.get("role") != "authenticated" or UUID(claims["sub"]) != user_id:
                return None
            # Auth rejects a signed-out session at /user, but skips that check for a
            # token that names no session.
            if UUID(claims["session_id"]).int == 0:
                return None
        except (jwt.InvalidTokenError, KeyError, TypeError, ValueError, AttributeError):
            return None
        return Principal(user_id, email, _display_name(user.get("user_metadata")))


def _display_name(metadata: object) -> str | None:
    if not isinstance(metadata, dict):
        return None
    # Sign-up stores `display_name`; other providers use `full_name` or `name`.
    for key in ("display_name", "full_name", "name"):
        value = metadata.get(key)
        if isinstance(value, str):
            cleaned = " ".join(value.replace("\x00", "").split())[:120]
            if cleaned:
                return cleaned
    return None


def configured_identity(client: httpx.Client) -> SupabaseIdentity:
    from os import environ
    from urllib.parse import urlsplit

    url = environ.get("TRIPPLAN_SUPABASE_AUTH_URL", "").rstrip("/")
    key = environ.get("TRIPPLAN_SUPABASE_PUBLIC_KEY", "")
    parsed = urlsplit(url)
    if (
        not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment
        or (parsed.scheme != "https" and not (
            parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1", "::1"}
        ))
        or not key
    ):
        raise RuntimeError("Configure the Supabase Auth URL and publishable key.")
    return SupabaseIdentity(url, key, client)
