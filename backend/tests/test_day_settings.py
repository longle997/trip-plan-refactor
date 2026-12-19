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
        self.assertEqual(self.client.request("DELETE", target, json={"expectedRevision": before["revision"],"confirm": True}).status_code, 409)
        edited = self.client.put(target, json={"date": "2027-02-11", "expectedRevision": current["revision"]})
        self.assertEqual(edited.status_code, 200)
        after = self.trip()
        self.assertEqual(after["days"][0]["activities"][0]["id"], created.json()["id"])
        self.assertEqual(after["days"][0]["date"], "2027-02-11")

    def test_day_delete_requires_confirmation_and_only_removes_target_activities(self):
        first, second, *_ = self.trip()["days"]
        for day in (first, second):
            self.client.post(self.path + f'/days/{day["id"]}/activities', json={"title": day["date"]}).raise_for_status()
        before = self.trip()
        day_path = self.path + f'/days/{first["id"]}'
        payload = {"expectedRevision": before["revision"]}
        self.assertEqual(self.client.request("DELETE", day_path, json=payload).status_code, 422)
        self.assertEqual(self.trip(), before)
        self.assertEqual(self.client.request("DELETE", day_path, json={**payload, "confirm": True}).status_code, 204)
        after = self.trip()
        self.assertEqual(len(after["days"]), 3)
        self.assertEqual(after["days"][0]["id"], second["id"])
        self.assertEqual(after["days"][0]["activities"][0]["title"], second["date"])

    def test_confirmed_activity_delete_from_undated_day(self):
        response = self.client.post(self.path + "/days", json={"date": None, "expectedRevision": 0})
        day = response.raise_for_status().json()["days"][-1]
        activities = self.path + f'/days/{day["id"]}/activities'
        first = self.client.post(activities, json={"title": "To remove"}).raise_for_status().json()
        self.client.post(activities, json={"title": "Keep"}).raise_for_status()
        target = activities + "/" + first["id"]
        revision = self.trip()["revision"]
        self.assertEqual(self.client.request("DELETE", target, json={"expectedRevision": revision}).status_code, 422)
        self.assertEqual(self.client.request("DELETE", target, json={
            "expectedRevision": revision, "confirm": True,
        }).status_code, 204)
        self.assertEqual([a["title"] for a in self.trip()["days"][-1]["activities"]], ["Keep"])

    def test_trip_preferences_are_persisted_and_stale_settings_cannot_overwrite_them(self):
        before = self.trip()
        self.assertEqual(before.get("itineraryMode"), "grouped")
        endpoint = self.path + "/settings"
        self.assertEqual(self.client.put(endpoint, json={
            "title": " Revised itinerary ", "itineraryMode": "chronological", "expectedRevision": before["revision"],
        }).status_code, 200)
        updated = self.trip()
        self.assertEqual(updated["title"], "Revised itinerary")
        self.assertEqual(updated["itineraryMode"], "chronological")
        self.assertEqual(updated["days"], before["days"])
        self.assertEqual(self.client.put(endpoint, json={
            "title": "Stale title", "itineraryMode": "grouped", "expectedRevision": before["revision"],
        }).status_code, 409)
        self.assertEqual(self.trip(), updated)
