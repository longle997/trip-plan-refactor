from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

from identity_fixture import OWNER_HEADER, FixtureIdentity
from pg_fixture import create_schema
from tripplan.endpoints.access import validate_frontend_origin
from tripplan.main import create_app
from tripplan.repositories.database import _transport_options

PUBLIC = "https://tripplan.example"
TRIP = {"title": "Synthetic", "startDate": "2027-01-01", "endDate": "2027-01-02"}


class OriginTests(TestCase):
    def test_accepts_loopback_or_one_public_https_origin(self):
        for origin in ("http://127.0.0.1:5173", "http://localhost:20123", PUBLIC, "https://tripplan.example:8443"):
            self.assertEqual(validate_frontend_origin(origin), origin)

    def test_rejects_anything_that_would_not_match_a_browser_origin(self):
        for origin in (
            "", "null", "http://tripplan.example", PUBLIC + "/", PUBLIC + "/app", PUBLIC + "?x=1",
            "https://user@tripplan.example", "https://Tripplan.example", "https://*.vercel.app",
            "https://tripplan.example:443", "tripplan.example", "ftp://tripplan.example",
        ):
            with self.subTest(origin=origin), self.assertRaises(ValueError):
                validate_frontend_origin(origin)


class HostedAccessTests(TestCase):
    def setUp(self):
        with patch.dict("os.environ", {"TRIPPLAN_FRONTEND_ORIGIN": PUBLIC}):
            app = create_app(create_schema(self), identity=FixtureIdentity())
        self.client = self.enterContext(TestClient(
            app, base_url=PUBLIC, client=("203.0.113.2", 49210), headers=OWNER_HEADER,
        ))

    def test_remote_browsers_on_the_public_origin_can_use_the_api(self):
        created = self.client.post("/api/trips", headers={"Origin": PUBLIC}, json=TRIP)
        self.assertEqual(created.status_code, 201)
        self.assertIn("no-store", created.headers["Cache-Control"])

    def test_other_origins_and_hosts_are_refused(self):
        for origin in ("null", "https://other.example", "http://tripplan.example"):
            with self.subTest(origin=origin):
                refused = self.client.post("/api/trips", headers={"Origin": origin}, json=TRIP)
                self.assertEqual(refused.status_code, 403)
        self.assertEqual(self.client.get("/api/trips").json(), [])
        for host in ("other.example", "127.0.0.1"):
            self.assertEqual(self.client.get("/api/health", headers={"Host": host}).status_code, 400)

    def test_mcp_posts_from_the_plugin_host_are_not_treated_as_browser_writes(self):
        started = self.client.post("/mcp", headers={"Origin": "https://chatgpt.com"}, json={
            "jsonrpc": "2.0", "id": 1, "method": "initialize",
            "params": {"protocolVersion": "2025-03-26"},
        })
        self.assertEqual(started.status_code, 200, started.text)
        self.assertEqual(started.json()["result"]["serverInfo"]["name"], "go-mates")


class TransportTests(TestCase):
    def test_tls_is_required_for_a_database_on_another_machine(self):
        with patch.dict("os.environ", {}, clear=True):
            self.assertEqual(_transport_options("host=aws-0.pooler.supabase.com dbname=postgres"), {"sslmode": "require"})
            self.assertEqual(_transport_options("postgresql://app@db.example/postgres"), {"sslmode": "require"})
            for dsn in (
                "host=127.0.0.1 dbname=tripplan", "dbname=tripplan", "host=/var/run/postgresql dbname=tripplan",
                "host=db.example dbname=tripplan sslmode=verify-full",
            ):
                self.assertEqual(_transport_options(dsn), {}, dsn)
