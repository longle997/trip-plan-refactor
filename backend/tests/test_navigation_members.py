from unittest import TestCase

from fastapi.testclient import TestClient

from identity_fixture import FixtureIdentity, OWNER_HEADER
from pg_fixture import create_schema
from tripplan.main import create_app


class NavigationMembersTests(TestCase):
    def setUp(self):
        self.client = self.enterContext(TestClient(
            create_app(create_schema(self), identity=FixtureIdentity()),
            base_url="http://localhost", client=("127.0.0.1", 0), headers=OWNER_HEADER,
        ))
        trip = self.client.post("/api/trips", json={
            "title": "Four-day roster", "startDate": "2027-02-12", "endDate": "2027-02-15",
        }).raise_for_status().json()
        self.path = "/api/trips/" + trip["id"]

    def trip(self):
        return self.client.get(self.path).raise_for_status().json()

    def test_member_edit_and_confirmed_deletion_preserve_other_roster_rows(self):
        first = self.client.post(self.path + "/members", json={
            "name": "An", "phone": "0700000000", "expectedRevision": self.trip()["revision"],
        })
        self.assertEqual(first.status_code, 201, first.text)
        first = first.json()
        second = self.client.post(self.path + "/members", json={
            "name": "Bình", "phone": "", "expectedRevision": self.trip()["revision"],
        }).raise_for_status().json()
        edit = self.client.put(self.path + "/members/" + first["id"], json={
            "name": "An Nguyễn", "phone": "0700000000", "expectedRevision": self.trip()["revision"],
        }).raise_for_status().json()
        self.assertEqual(edit["id"], first["id"])
        self.assertEqual(self.trip()["members"][0]["name"], "An Nguyễn")
        path = self.path + "/members/" + first["id"]
        revision = self.trip()["revision"]
        self.assertEqual(self.client.request("DELETE", path, json={"expectedRevision": revision}).status_code, 422)
        self.assertEqual(self.client.request("DELETE", path, json={
            "expectedRevision": revision, "confirm": True,
        }).status_code, 204)
        self.assertEqual(self.trip()["members"], [second])

    def test_section_order_and_visibility_preserve_itinerary(self):
        snapshot = self.trip()
        sections = [
            {"id": "members", "visible": False},
            {"id": "itinerary", "visible": True},
        ]
        response = self.client.put(self.path + "/sections", json={
            "sections": sections, "expectedRevision": snapshot["revision"],
        })
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.trip()["sections"], sections)
        self.assertEqual(self.trip()["days"], snapshot["days"])
