from unittest import TestCase

from fastapi.testclient import TestClient

from identity_fixture import FixtureIdentity, OWNER_HEADER
from pg_fixture import create_schema
from tripplan.main import create_app


class DaySettingsTests(TestCase):
    def setUp(self):
        self.client = self.enterContext(TestClient(
            create_app(create_schema(self), identity=FixtureIdentity()),
            base_url="http://localhost", client=("127.0.0.1", 0), headers=OWNER_HEADER,
        ))
        trip = self.client.post("/api/trips", json={
            "title": "Four-day itinerary", "startDate": "2027-02-12", "endDate": "2027-02-15",
        }).raise_for_status().json()
        self.path = "/api/trips/" + trip["id"]

    def trip(self):
        return self.client.get(self.path).raise_for_status().json()

    def test_add_undated_day_then_set_its_date_without_changing_its_id(self):
        before = self.trip()
        response = self.client.post(self.path + "/days", json={"date": None, "expectedRevision": before["revision"]})
        self.assertEqual(response.status_code, 201)
        added = self.trip()
        self.assertEqual(len(added["days"]), 5)
        day = added["days"][-1]
        self.assertIsNone(day["date"])
        target = self.path + f'/days/{day["id"]}'
        response = self.client.put(target, json={"date": "2027-02-18", "expectedRevision": added["revision"]})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.trip()["days"][-1]["id"], day["id"])
        self.assertEqual(self.trip()["days"][-1]["date"], "2027-02-18")

    def test_revising_date_preserves_activity_and_stale_delete_does_not_remove_it(self):
        before = self.trip()
        day = before["days"][0]
        self.assertIn("id", day, "Every persisted itinerary day needs a stable ID.")
        # Existing date-based clients should still resolve a dated row.
        created = self.client.post(self.path + "/days/2027-02-12/activities", json={"title": "Keep after date edit"})
        self.assertEqual(created.status_code, 201)
        current = self.trip()
        target = self.path + f'/days/{day["id"]}'
        self.assertEqual(self.client.request("DELETE", target, json={"expectedRevision": before["revision"]}).status_code, 409)
        edited = self.client.put(target, json={"date": "2027-02-11", "expectedRevision": current["revision"]})
        self.assertEqual(edited.status_code, 200)
        after = self.trip()
        self.assertEqual(after["days"][0]["activities"][0]["id"], created.json()["id"])
        self.assertEqual(after["days"][0]["date"], "2027-02-11")
