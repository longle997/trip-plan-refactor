"""Audience-bound MCP access tokens. Separate from browser Supabase sessions."""
from base64 import urlsafe_b64encode
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from os import environ
from secrets import token_urlsafe
from urllib.parse import urlencode, urlsplit
from uuid import UUID

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import load_pem_private_key
from jwt.algorithms import RSAAlgorithm

from ..endpoints.access import LOOPBACK_HOSTS
from ..models.agent import AgentError, ConsentRequest
from ..models.collaboration import Principal

KID = "go-mates-1"
CODE_TTL = timedelta(minutes=5)
ACCESS_TTL = timedelta(hours=1)
SCOPES = "profile trips.read trips.write"


def _b64url_sha256(value: str) -> str:
    return urlsafe_b64encode(sha256(value.encode("ascii")).digest()).decode("ascii").rstrip("=")


class McpOAuth:
    def __init__(self, origin: str, private_pem: str | None = None):
        self.origin = origin.rstrip("/")
        self.issuer = self.origin
        self.resource = self.origin + "/mcp"
        pem = private_pem if private_pem is not None else environ.get("TRIPPLAN_MCP_JWT_PRIVATE_KEY", "")
        if pem.strip():
            self.private_key = load_pem_private_key(pem.encode(), password=None)
        else:
            self.private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        self.public_key = self.private_key.public_key()
        self._jwk = RSAAlgorithm.to_jwk(self.public_key, as_dict=True)
        self._jwk.update({"kid": KID, "use": "sig", "alg": "RS256"})

    def jwks(self) -> dict:
        return {"keys": [dict(self._jwk)]}

    def authorization_server_metadata(self) -> dict:
        return {
            "issuer": self.issuer,
            "authorization_endpoint": self.origin + "/oauth/authorize",
            "token_endpoint": self.origin + "/oauth/token",
            "jwks_uri": self.origin + "/oauth/jwks",
            "registration_endpoint": self.origin + "/oauth/register",
            "response_types_supported": ["code"],
            "grant_types_supported": ["authorization_code"],
            "code_challenge_methods_supported": ["S256"],
            "token_endpoint_auth_methods_supported": ["none"],
            "scopes_supported": SCOPES.split(),
        }

    def protected_resource_metadata(self) -> dict:
        return {
            "resource": self.resource,
            "authorization_servers": [self.issuer],
            "bearer_methods_supported": ["header"],
            "scopes_supported": SCOPES.split(),
        }

    def www_authenticate(self) -> str:
        metadata = self.origin + "/.well-known/oauth-protected-resource"
        return f'Bearer realm="Go-Mates", resource_metadata="{metadata}"'

    def consent_url(self, params: dict[str, str]) -> str:
        return self.origin + "/oauth/consent?" + urlencode(params)

    def allowed_redirect(self, uri: str) -> bool:
        try:
            parsed = urlsplit(uri)
        except ValueError:
            return False
        if parsed.scheme == "http" and parsed.hostname in LOOPBACK_HOSTS and parsed.username is None:
            return True
        allowed = {
            item.strip() for item in environ.get("TRIPPLAN_OAUTH_REDIRECT_URIS", "").split(",") if item.strip()
        }
        return uri in allowed

    def authorize_redirect(self, query: dict[str, str]) -> str:
        if query.get("response_type") != "code":
            raise AgentError("VALIDATION_ERROR", "response_type must be code.")
        if query.get("code_challenge_method", "S256") != "S256":
            raise AgentError("VALIDATION_ERROR", "code_challenge_method must be S256.")
        challenge = query.get("code_challenge") or ""
        if not (43 <= len(challenge) <= 128):
            raise AgentError("VALIDATION_ERROR", "code_challenge is required.")
        redirect = query.get("redirect_uri") or ""
        if not self.allowed_redirect(redirect):
            raise AgentError("VALIDATION_ERROR", "This redirect URI is not allowed.")
        resource = query.get("resource") or self.resource
        if resource != self.resource:
            raise AgentError("VALIDATION_ERROR", "resource must be this MCP server.")
        client_id = query.get("client_id") or ""
        if not client_id or len(client_id) > 200:
            raise AgentError("VALIDATION_ERROR", "client_id is required.")
        return self.consent_url({
            "client_id": client_id,
            "redirect_uri": redirect,
            "code_challenge": challenge,
            "state": query.get("state") or "",
            "resource": resource,
            "scope": query.get("scope") or SCOPES,
            "response_type": "code",
        })

    def register_client(self, body: dict) -> dict:
        redirects = body.get("redirect_uris") if isinstance(body, dict) else None
        if not isinstance(redirects, list) or not redirects:
            raise AgentError("VALIDATION_ERROR", "redirect_uris is required.")
        for uri in redirects:
            if not isinstance(uri, str) or not self.allowed_redirect(uri):
                raise AgentError("VALIDATION_ERROR", "This redirect URI is not allowed.")
        return {
            "client_id": "go-mates-" + token_urlsafe(8),
            "redirect_uris": redirects,
            "token_endpoint_auth_method": "none",
            "grant_types": ["authorization_code"],
            "response_types": ["code"],
        }

    def issue_redirect(self, user: Principal, body: ConsentRequest) -> str:
        if not self.allowed_redirect(body.redirect_uri):
            raise AgentError("VALIDATION_ERROR", "This redirect URI is not allowed.")
        parsed = urlsplit(body.redirect_uri)
        extra = []
        if parsed.query:
            extra.append(parsed.query)
        if not body.approve:
            extra.append(urlencode({"error": "access_denied", "state": body.state} if body.state else {"error": "access_denied"}))
            return parsed._replace(query="&".join(extra)).geturl()
        resource = body.resource or self.resource
        if resource != self.resource:
            raise AgentError("VALIDATION_ERROR", "resource must be this MCP server.")
        now = datetime.now(timezone.utc)
        code = jwt.encode(
            {
                "typ": "oauth-code",
                "sub": str(user.id),
                "email": user.email,
                "name": user.display_name,
                "client_id": body.client_id,
                "redirect_uri": body.redirect_uri,
                "code_challenge": body.code_challenge,
                "aud": "go-mates:authorization-code",
                "iss": self.issuer,
                "scope": body.scope or SCOPES,
                "resource": resource,
                "exp": now + CODE_TTL,
                "iat": now,
                "jti": token_urlsafe(12),
            },
            self.private_key,
            algorithm="RS256",
            headers={"kid": KID},
        )
        params = {"code": code}
        if body.state:
            params["state"] = body.state
        extra.append(urlencode(params))
        return parsed._replace(query="&".join(extra)).geturl()

    def exchange_token(self, form: dict[str, str]) -> dict:
        if form.get("grant_type") != "authorization_code":
            raise AgentError("VALIDATION_ERROR", "grant_type must be authorization_code.")
        code = form.get("code") or ""
        verifier = form.get("code_verifier") or ""
        redirect = form.get("redirect_uri") or ""
        try:
            claims = jwt.decode(
                code, self.public_key, algorithms=["RS256"],
                audience="go-mates:authorization-code", issuer=self.issuer,
            )
        except jwt.PyJWTError as error:
            raise AgentError("VALIDATION_ERROR", "Authorization code is not valid.") from error
        if claims.get("typ") != "oauth-code":
            raise AgentError("VALIDATION_ERROR", "Authorization code is not valid.")
        if claims.get("redirect_uri") != redirect:
            raise AgentError("VALIDATION_ERROR", "redirect_uri does not match.")
        if form.get("client_id") and form["client_id"] != claims.get("client_id"):
            raise AgentError("VALIDATION_ERROR", "client_id does not match.")
        if _b64url_sha256(verifier) != claims.get("code_challenge"):
            raise AgentError("VALIDATION_ERROR", "PKCE verification failed.")
        now = datetime.now(timezone.utc)
        token = jwt.encode(
            {
                "typ": "mcp-access",
                "sub": claims["sub"],
                "email": claims.get("email"),
                "name": claims.get("name"),
                "aud": claims.get("resource") or self.resource,
                "iss": self.issuer,
                "scope": claims.get("scope") or SCOPES,
                "exp": now + ACCESS_TTL,
                "iat": now,
            },
            self.private_key,
            algorithm="RS256",
            headers={"kid": KID},
        )
        return {
            "access_token": token,
            "token_type": "Bearer",
            "expires_in": int(ACCESS_TTL.total_seconds()),
            "scope": claims.get("scope") or SCOPES,
        }

    def principal(self, token: str | None) -> Principal | None:
        if not token or len(token) > 8192 or not token.isascii() or any(c.isspace() for c in token):
            return None
        try:
            claims = jwt.decode(
                token, self.public_key, algorithms=["RS256"],
                audience=self.resource, issuer=self.issuer,
            )
            if claims.get("typ") != "mcp-access":
                return None
            user_id = UUID(claims["sub"])
            email = claims.get("email") or "mcp@invalid"
            name = claims.get("name")
            display = name if isinstance(name, str) and name.strip() else None
            return Principal(user_id, email, display)
        except (jwt.PyJWTError, KeyError, TypeError, ValueError):
            return None
