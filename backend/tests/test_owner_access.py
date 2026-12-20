from unittest import TestCase
from uuid import uuid4

from fastapi.testclient import TestClient
import psycopg

from pg_fixture import create_schema
from tripplan.models.collaboration import Principal
from tripplan.main import create_app

TRIP = {"title": "Four-day trip", "startDate": "2027-02-26", "endDate": "2027-03-01"}


class Identities:
    def __init__(self):
        self.users = {"one": uuid4(), "two": uuid4()}

    def user_id(self, token):
        return self.users.get(token)

    def principal(self, token):
        identity = self.user_id(token)
        return Principal(identity, f"{token}@example.test") if identity else None


class OwnerAccessTests(TestCase):
    def setUp(self):
        self.identities = Identities()
        self.dsn = create_schema(self)
        app = create_app(self.dsn, identity=self.identities)
        self.client = self.enterContext(TestClient(app, base_url="http://localhost", client=("127.0.0.1", 0)))
        self.one = {"Authorization": "Bearer one"}
        self.two = {"Authorization": "Bearer two"}

    def make_trip(self):
        response = self.client.post("/api/trips", json=TRIP, headers=self.one)
        self.assertEqual(response.status_code, 201, response.text)
        return f'/api/trips/{response.json()["id"]}'

    def test_only_owner_sees_private_trips_and_can_change_them(self):
        trip = self.make_trip()
        self.assertEqual(self.client.get(trip, headers=self.one).json()["access"], "owner")
        self.assertEqual(self.client.get("/api/trips", headers=self.two).json(), [])
        self.assertEqual(self.client.get(trip, headers=self.two).status_code, 404)
        self.assertEqual(self.client.post(trip + "/share-link", headers=self.two).status_code, 404)
        self.assertEqual(self.client.post(trip + "/days/2027-02-26/activities", headers=self.two,
                                          json={"title": "No access"}).status_code, 404)

    def test_signed_out_and_revoked_sessions_cannot_write(self):
        trip = self.make_trip()
        self.assertEqual(self.client.post("/api/session").status_code, 405)
        self.assertEqual(self.client.get(trip).status_code, 404)
        del self.identities.users["one"]
        self.assertEqual(self.client.get("/api/session", headers=self.one).json(), {"signedIn": False})
        self.assertEqual(self.client.post("/api/trips", json=TRIP, headers=self.one).status_code, 401)

    def test_share_link_is_read_only_for_a_different_signed_in_account(self):
        trip = self.make_trip()
        share = self.client.post(trip + "/share-link", headers=self.one).json()["key"]
        self.assertEqual(self.client.get(trip, headers={**self.two, "X-Trip-View-Key": share}).json()["access"], "viewer")
        self.assertEqual(self.client.get(trip, headers={"X-Trip-View-Key": share}).json()["access"], "viewer")


    def test_unassigned_legacy_trips_are_not_claimable_through_old_links(self):
        from tripplan.utils.tokens import new_token, token_digest
        trip_id = uuid4()
        old_link = new_token()
        with psycopg.connect(self.dsn) as conn:
            conn.execute(
                "INSERT INTO trips (id, title, start_date, end_date) VALUES (%s, 'Legacy', '2027-02-26', '2027-03-01')",
                (trip_id,),
            )
            conn.execute("INSERT INTO share_links (trip_id, digest) VALUES (%s, %s)", (trip_id, token_digest(old_link)))
        self.assertEqual(self.client.get("/api/trips", headers=self.one).json(), [])
        self.assertEqual(self.client.get(f"/api/trips/{trip_id}", headers={
            **self.one, "X-Trip-View-Key": old_link,
        }).status_code, 404)
