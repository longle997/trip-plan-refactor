from os import environ
from unittest import TestCase
from unittest.mock import patch
from uuid import UUID, uuid4

import httpx
import jwt

from tripplan.services.supabase_identity import AuthUnavailable, SupabaseIdentity, configured_identity


class IdentityTests(TestCase):
    def setUp(self):
        self.user_id = uuid4()
        self.claims = {"sub": str(self.user_id), "session_id": str(uuid4()), "role": "authenticated"}
        self.status = 200
        self.user = {"id": str(self.user_id), "email": "unit@example.test", "email_confirmed_at": "2026-12-19T10:40:00Z", "is_anonymous": False}
        self.client = self.enterContext(httpx.Client(transport=httpx.MockTransport(self.upstream)))
        self.identity = SupabaseIdentity("http://127.0.0.1:9999", "public-test-key", self.client)

    @property
    def token(self):
        return jwt.encode(self.claims, "test-only-provider-key-with-32-bytes", algorithm="HS256")

    def upstream(self, request):
        self.assertEqual(str(request.url), "http://127.0.0.1:9999/user")
        self.assertEqual(request.headers["authorization"], f"Bearer {self.token}")
        self.assertEqual(request.headers["apikey"], "public-test-key")
        return httpx.Response(self.status, json=self.user)

    def test_requires_verified_provider_user(self):
        self.assertEqual(self.identity.user_id(self.token), self.user_id)

    def test_a_token_without_a_session_is_not_authorized(self):
        for session_id in (None, "", "not-a-uuid", str(UUID(int=0))):
            self.claims["session_id"] = session_id
            self.assertIsNone(self.identity.user_id(self.token), session_id)
        del self.claims["session_id"]
        self.assertIsNone(self.identity.user_id(self.token))

    def test_account_display_name_is_optional_and_only_for_presentation(self):
        self.user["user_metadata"] = {"display_name": "  Gia\x00 Linh  ", "role": "owner"}
        actor = self.identity.principal(self.token)
        self.assertEqual(actor.display_name, "Gia Linh")
        self.assertEqual(actor.id, self.user_id)
        self.user["user_metadata"] = {"display_name": "Sign-up", "full_name": "Other"}
        self.assertEqual(self.identity.principal(self.token).display_name, "Sign-up")
        self.user["user_metadata"] = {"display_name": "   ", "full_name": "Provider Name"}
        self.assertEqual(self.identity.principal(self.token).display_name, "Provider Name")
        self.user["user_metadata"] = {"name": "A" * 200}
        self.assertEqual(len(self.identity.principal(self.token).display_name), 120)
        self.user["user_metadata"] = {"name": []}
        self.assertIsNone(self.identity.principal(self.token).display_name)

    def test_unverified_or_mismatched_account_is_not_authorized(self):
        self.user["email_confirmed_at"] = None
        self.assertIsNone(self.identity.user_id(self.token))
        self.user["email_confirmed_at"] = "2026-12-19T10:40:00Z"
        self.user["id"] = str(uuid4())
        self.assertIsNone(self.identity.user_id(self.token))

    def test_upstream_outage_is_distinguished_from_expired_session(self):
        self.status = 403
        self.assertIsNone(self.identity.user_id(self.token))
        self.status = 401
        self.assertIsNone(self.identity.user_id(self.token))
        self.status = 503
        with self.assertRaises(AuthUnavailable):
            self.identity.user_id(self.token)
        self.assertIsNone(self.identity.user_id(None))

    def test_configuration_needs_only_the_auth_url_and_publishable_key(self):
        values = {"TRIPPLAN_SUPABASE_AUTH_URL": "https://example.supabase.co/auth/v1", "TRIPPLAN_SUPABASE_PUBLIC_KEY": "public"}
        with patch.dict(environ, values, clear=True):
            self.assertEqual(configured_identity(self.client).user_url, "https://example.supabase.co/auth/v1/user")
        for broken in ({}, {**values, "TRIPPLAN_SUPABASE_AUTH_URL": "http://example.supabase.co/auth/v1"}):
            with patch.dict(environ, broken, clear=True), self.assertRaises(RuntimeError):
                configured_identity(self.client)
