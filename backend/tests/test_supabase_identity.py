from unittest import TestCase
from uuid import uuid4

import httpx
import jwt

from tripplan.services.supabase_identity import AuthUnavailable, SupabaseIdentity


class IdentityTests(TestCase):
    def setUp(self):
        self.user_id = uuid4()
        self.session_id = uuid4()
        self.token = jwt.encode(
            {"sub": str(self.user_id), "session_id": str(self.session_id), "role": "authenticated"},
            "test-only-provider-key-with-32-bytes", algorithm="HS256",
        )
        self.status = 200
        self.user = {"id": str(self.user_id), "email": "unit@example.test", "email_confirmed_at": "2026-12-19T10:40:00Z", "is_anonymous": False}
        self.checked_pairs = []
        self.active = True
        self.client = self.enterContext(httpx.Client(transport=httpx.MockTransport(self.upstream)))
        self.identity = SupabaseIdentity("http://127.0.0.1:9999", "public-test-key", self.check_session, self.client)

    def upstream(self, request):
        self.assertEqual(str(request.url), "http://127.0.0.1:9999/user")
        self.assertEqual(request.headers["authorization"], f"Bearer {self.token}")
        self.assertEqual(request.headers["apikey"], "public-test-key")
        return httpx.Response(self.status, json=self.user)

    def check_session(self, session, user):
        self.checked_pairs.append((session, user))
        return self.active

    def test_requires_verified_provider_user_and_active_session(self):
        self.assertEqual(self.identity.user_id(self.token), self.user_id)
        self.assertEqual(self.checked_pairs, [(self.session_id, self.user_id)])
        self.active = False
        self.assertIsNone(self.identity.user_id(self.token))

    def test_account_display_name_is_optional_and_only_for_presentation(self):
        self.user["user_metadata"] = {"full_name": "  Gia\x00 Linh  ", "role": "owner"}
        actor = self.identity.principal(self.token)
        self.assertEqual(actor.display_name, "Gia Linh")
        self.assertEqual(actor.id, self.user_id)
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
        self.assertEqual(self.checked_pairs, [])

    def test_upstream_outage_is_distinguished_from_expired_session(self):
        self.status = 401
        self.assertIsNone(self.identity.user_id(self.token))
        self.status = 503
        with self.assertRaises(AuthUnavailable):
            self.identity.user_id(self.token)
        self.assertIsNone(self.identity.user_id(None))
