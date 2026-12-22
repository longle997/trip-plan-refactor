"""Verify a Supabase user remotely, then check its still-active database session."""
from collections.abc import Callable
from uuid import UUID

import httpx
import jwt
import psycopg

from ..models.collaboration import Principal, normalize_email


class AuthUnavailable(Exception):
    """The identity or session provider did not return a reliable answer."""


class SupabaseIdentity:
    def __init__(self, auth_url: str, public_key: str, active_session: Callable[[UUID, UUID], bool], client: httpx.Client):
        self.user_url = auth_url.rstrip("/") + "/user"
        self.public_key = public_key
        self.active_session = active_session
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
            # Read its session identifier only after the provider accepts it.
            claims = jwt.decode(token, options={"verify_signature": False})
            if claims.get("role") != "authenticated" or UUID(claims["sub"]) != user_id:
                return None
            session_id = UUID(claims["session_id"])
        except (jwt.InvalidTokenError, KeyError, TypeError, ValueError, AttributeError):
            return None
        try:
            metadata = user.get("user_metadata")
            full_name = metadata.get("full_name") or metadata.get("name") if isinstance(metadata, dict) else None
            display_name = " ".join(full_name.replace("\x00", "").split())[:120] if isinstance(full_name, str) else None
            return Principal(user_id, email, display_name) if self.active_session(session_id, user_id) else None
        except psycopg.Error:
            raise AuthUnavailable from None


def configured_identity(client: httpx.Client) -> SupabaseIdentity:
    from os import environ
    from urllib.parse import urlsplit

    from ..repositories.auth_sessions import AuthSessions
    from ..repositories.database import PostgresDatabase

    url = environ.get("TRIPPLAN_SUPABASE_AUTH_URL", "").rstrip("/")
    key = environ.get("TRIPPLAN_SUPABASE_PUBLIC_KEY", "")
    dsn = environ.get("TRIPPLAN_AUTH_SESSION_DSN", "")
    parsed = urlsplit(url)
    if (
        not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment
        or (parsed.scheme != "https" and not (
            parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1", "::1"}
        ))
        or not key or not dsn
    ):
        raise RuntimeError("Configure the Supabase Auth URL, public key, and read-only session connection.")
    return SupabaseIdentity(url, key, AuthSessions(PostgresDatabase(dsn)).active, client)
