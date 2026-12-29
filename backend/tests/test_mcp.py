from base64 import urlsafe_b64encode
from hashlib import sha256
from secrets import token_urlsafe
from unittest import TestCase
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from fastapi.testclient import TestClient

from identity_fixture import FixtureIdentity, OWNER_HEADER
from pg_fixture import create_schema
from tripplan.main import create_app

PUBLIC = "https://tripplan.example"
CAFE = "catalog-dalat-example-cafe"


def challenge_for(verifier: str) -> str:
    return urlsafe_b64encode(sha256(verifier.encode("ascii")).digest()).decode("ascii").rstrip("=")


class McpTests(TestCase):
    def setUp(self):
        with patch.dict("os.environ", {"TRIPPLAN_FRONTEND_ORIGIN": PUBLIC}):
            app = create_app(create_schema(self), identity=FixtureIdentity())
        self.client = self.enterContext(TestClient(
            app, base_url=PUBLIC, client=("203.0.113.2", 49210), headers=OWNER_HEADER,
        ))

    def rpc(self, method, params=None, token=None, origin=None, rpc_id=1):
        headers = {}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        if origin:
            headers["Origin"] = origin
        return self.client.post("/mcp", json={
            "jsonrpc": "2.0", "id": rpc_id, "method": method, "params": params or {},
        }, headers=headers)

    def call(self, name, arguments=None, token=None, origin=None):
        return self.rpc("tools/call", {"name": name, "arguments": arguments or {}}, token=token, origin=origin)

    def envelope(self, response):
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        return body["result"]["structuredContent"]

    def link_account(self):
        verifier = token_urlsafe(48)
        challenge = challenge_for(verifier)
        redirect_uri = "http://127.0.0.1/callback"
        authorize = self.client.get("/oauth/authorize", params={
            "response_type": "code",
            "client_id": "go-mates-test",
            "redirect_uri": redirect_uri,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "state": "s1",
            "resource": PUBLIC + "/mcp",
        }, follow_redirects=False)
        self.assertEqual(authorize.status_code, 302, authorize.text)
        self.assertIn("/oauth/consent", authorize.headers["location"])
        consent = self.client.post("/api/oauth/consent", json={
            "clientId": "go-mates-test",
            "redirectUri": redirect_uri,
            "codeChallenge": challenge,
            "state": "s1",
            "resource": PUBLIC + "/mcp",
            "approve": True,
        })
        self.assertEqual(consent.status_code, 200, consent.text)
        from urllib.parse import parse_qs, urlsplit
        code = parse_qs(urlsplit(consent.json()["redirect"]).query)["code"][0]
        token = self.client.post("/oauth/token", data={
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": redirect_uri,
            "client_id": "go-mates-test",
            "code_verifier": verifier,
        })
        self.assertEqual(token.status_code, 200, token.text)
        return token.json()["access_token"]

    def test_public_initialize_and_catalog_from_a_foreign_origin(self):
        started = self.rpc("initialize", {"protocolVersion": "2025-03-26"}, origin="https://chatgpt.com")
        self.assertEqual(started.status_code, 200, started.text)
        self.assertEqual(started.json()["result"]["serverInfo"]["name"], "go-mates")
        listed = self.rpc("tools/list")
        names = [tool["name"] for tool in listed.json()["result"]["tools"]]
        self.assertEqual(names[:3], ["search_locations", "get_location_details", "estimate_route"])
        self.assertIn("create_trip", names)
        found = self.envelope(self.call("search_locations", {
            "destination": "Da Lat", "query": "quiet cafe", "category": "cafe",
            "preferredTags": ["quiet", "scenic"],
        }, origin="https://chatgpt.com"))
        self.assertEqual(found["status"], "ok")
        self.assertEqual(found["contractVersion"], "0.1.0")
        self.assertEqual(found["locations"][0]["id"], CAFE)
        self.assertIsNone(found["locations"][0]["popularityScore"])
        details = self.envelope(self.call("get_location_details", {"id": CAFE}))
        self.assertEqual(details["location"]["name"], "Example cafe")
        missing = self.envelope(self.call("get_location_details", {"id": "no-such-place"}))
        self.assertEqual(missing["code"], "NOT_FOUND_OR_FORBIDDEN")

    def test_estimate_route_uses_osrm_km(self):
        with patch("tripplan.services.agent.day_journey", new=AsyncMock(return_value={"km": 3.2})):
            result = self.envelope(self.call("estimate_route", {
                "pins": ["11.9404,108.4583", "11.9430,108.4380"], "profile": "driving",
            }))
        self.assertEqual(result["km"], 3.2)
        self.assertIn("OSRM", result["limitations"][0])

    def test_protected_tools_challenge_without_a_mcp_token(self):
        response = self.call("get_profile")
        self.assertEqual(response.status_code, 401)
        self.assertIn("resource_metadata=", response.headers["www-authenticate"])
        self.assertIn("/.well-known/oauth-protected-resource", response.headers["www-authenticate"])
        self.assertEqual(
            self.client.get("/api/trips", headers={"Authorization": "Bearer not-a-mcp-jwt"}).status_code,
            401,
        )

    def test_chatgpt_callback_is_not_invented(self):
        refused = self.client.get("/oauth/authorize", params={
            "response_type": "code",
            "client_id": "chatgpt",
            "redirect_uri": "https://chatgpt.com/connector/oauth/callback",
            "code_challenge": "a" * 43,
            "code_challenge_method": "S256",
        }, follow_redirects=False)
        self.assertEqual(refused.status_code, 400)
        register = self.client.post("/oauth/register", json={
            "redirect_uris": ["https://chatgpt.com/connector/oauth/callback"],
        })
        self.assertEqual(register.status_code, 400)

    def test_loopback_oauth_then_draft_approval_and_atomic_commit(self):
        metadata = self.client.get("/.well-known/oauth-protected-resource").json()
        self.assertEqual(metadata["resource"], PUBLIC + "/mcp")
        token = self.link_account()
        profile = self.envelope(self.call("get_profile", token=token))
        self.assertEqual(profile["displayName"], "Traveler")
        self.assertNotIn("email", profile)
        itinerary = {
            "title": "Example Da Lat weekend",
            "startDate": "2026-04-10",
            "endDate": "2026-04-12",
            "itineraryMode": "grouped",
            "days": [
                {"date": "2026-04-10", "activities": [{
                    "title": "Example cafe", "time": "09:00", "locationId": CAFE, "dayPart": "morning",
                }]},
                {"date": "2026-04-11", "activities": []},
                {"date": "2026-04-12", "activities": [{"title": "Lake walk", "time": "08:00"}]},
            ],
        }
        prepared = self.envelope(self.call("prepare_trip_draft", {"itinerary": itinerary}, token=token))
        self.assertEqual(prepared["state"], "awaiting_approval")
        self.assertTrue(prepared["approvalUrl"].endswith(f"/ai/drafts/{prepared['draftId']}/review"))
        self.assertEqual(self.client.get("/api/trips").json(), [])
        unapproved = self.envelope(self.call("create_trip", {
            "draftId": prepared["draftId"],
            "revision": prepared["revision"],
            "operationId": prepared["operationId"],
        }, token=token))
        self.assertEqual(unapproved["code"], "APPROVAL_REQUIRED")
        review = self.client.get(f"/api/ai/drafts/{prepared['draftId']}")
        self.assertEqual(review.status_code, 200, review.text)
        self.assertEqual(review.json()["itinerary"]["title"], "Example Da Lat weekend")
        decided = self.client.post(f"/api/ai/drafts/{prepared['draftId']}/decision", json={"approve": True})
        self.assertEqual(decided.status_code, 200, decided.text)
        self.assertEqual(decided.json()["state"], "approved")
        created = self.envelope(self.call("create_trip", {
            "draftId": prepared["draftId"],
            "revision": prepared["revision"],
            "operationId": prepared["operationId"],
        }, token=token))
        self.assertEqual(created["operationState"], "succeeded")
        self.assertEqual(created["tripUrl"], f"{PUBLIC}/trips/{created['tripId']}")
        replay = self.envelope(self.call("create_trip", {
            "draftId": prepared["draftId"],
            "revision": prepared["revision"],
            "operationId": prepared["operationId"],
        }, token=token))
        self.assertEqual(replay["tripId"], created["tripId"])
        trips = self.client.get("/api/trips").json()
        self.assertEqual(trips[0]["id"], created["tripId"])
        details = self.envelope(self.call("get_trip_details", {"tripId": created["tripId"]}, token=token))
        self.assertEqual(details["trip"]["days"][0]["activities"][0]["title"], "Example cafe")
        self.assertEqual(details["trip"]["days"][0]["activities"][0]["location"], "Example cafe")
        listed = self.envelope(self.call("get_my_trips", {"limit": 20}, token=token))
        self.assertEqual(listed["trips"][0]["access"], "owner")
        mcp_on_browser_api = self.client.get("/api/trips", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(mcp_on_browser_api.status_code, 401)

    def test_revising_a_draft_invalidates_the_previous_approval(self):
        token = self.link_account()
        first = self.envelope(self.call("prepare_trip_draft", {"itinerary": {
            "title": "First", "days": [{"date": None, "activities": [{"title": "Cafe"}]}],
        }}, token=token))
        self.client.post(f"/api/ai/drafts/{first['draftId']}/decision", json={"approve": True})
        second = self.envelope(self.call("prepare_trip_draft", {
            "draftId": first["draftId"],
            "itinerary": {"title": "Second", "days": [{"date": None, "activities": [{"title": "Market"}]}]},
        }, token=token))
        self.assertEqual(second["revision"], 2)
        stale = self.envelope(self.call("create_trip", {
            "draftId": first["draftId"],
            "revision": 1,
            "operationId": first["operationId"],
        }, token=token))
        self.assertEqual(stale["code"], "STALE_DRAFT")
        needed = self.envelope(self.call("create_trip", {
            "draftId": first["draftId"],
            "revision": 2,
            "operationId": first["operationId"],
        }, token=token))
        self.assertEqual(needed["code"], "APPROVAL_REQUIRED")

    def test_well_known_and_jwks_are_public(self):
        self.assertIn("authorization_endpoint", self.client.get("/.well-known/oauth-authorization-server").json())
        keys = self.client.get("/oauth/jwks").json()["keys"]
        self.assertEqual(keys[0]["kid"], "go-mates-1")
        other = self.client.get(f"/api/ai/drafts/{uuid4()}", headers={"Authorization": "Bearer test-only-owner"})
        self.assertEqual(other.status_code, 404)
