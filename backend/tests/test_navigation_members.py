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
        self.assertEqual(self.trip()["sections"], [
            sections[0], {"id": "expenses", "visible": True}, sections[1],
            {"id": "lodging", "visible": True}, {"id": "transport", "visible": True},
            {"id": "favorites", "visible": True}, {"id": "polls", "visible": True},
        ])
        self.assertEqual(self.trip()["days"], snapshot["days"])

    def test_view_link_redacts_contact_and_stale_mutation_does_not_overwrite(self):
        revision = self.trip()["revision"]
        data = {"name": "An", "phone": "0700000000", "expectedRevision": revision}
        member = self.client.post(self.path + "/members", json=data).raise_for_status().json()
        current = self.trip()["revision"]
        path = self.path + "/members/" + member["id"]
        self.assertEqual(self.client.put(path, json={**data, "name": "Stale"}).status_code, 409)
        share = self.client.post(self.path + "/share-link").raise_for_status().json()["key"]
        with TestClient(self.client.app, base_url="http://localhost", client=("127.0.0.1", 0)) as anonymous:
            view = anonymous.get(self.path, headers={"X-Trip-View-Key": share}).raise_for_status().json()
            self.assertEqual(view["access"], "viewer")
            self.assertEqual(view["members"], [{**member, "phone": ""}])
            self.assertEqual(anonymous.put(path, json={**data, "expectedRevision": current},
                                           headers={"X-Trip-View-Key": share}).status_code, 401)
        self.assertEqual(self.trip()["members"], [member])

    def test_section_changes_cannot_hide_every_section_or_reuse_ids(self):
        snapshot = self.trip()
        for sections in (
            [{"id": "itinerary", "visible": False}, {"id": "members", "visible": False}],
            [{"id": "itinerary", "visible": True}, {"id": "itinerary", "visible": False}],
        ):
            response = self.client.put(self.path + "/sections", json={
                "expectedRevision": snapshot["revision"], "sections": sections,
            })
            self.assertEqual(response.status_code, 422)
        self.assertEqual(self.trip(), snapshot)
