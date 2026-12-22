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

    def listed(self, trip_id):
        rows = self.client.get("/api/trips").raise_for_status().json()
        row = next(row for row in rows if row["id"] == trip_id)
        return row["startDate"], row["endDate"]

    def test_trip_dates_follow_the_dated_itinerary_days(self):
        undated = self.client.post("/api/trips", json={"title": "Undated"}).raise_for_status().json()
        path = "/api/trips/" + undated["id"]
        self.assertEqual(self.listed(undated["id"]), (None, None))
        self.client.put(path + f'/days/{undated["days"][0]["id"]}', json={
            "date": "2027-03-05", "expectedRevision": undated["revision"],
        }).raise_for_status()
        self.assertEqual(self.listed(undated["id"]), ("2027-03-05", "2027-03-05"))
        self.client.post(path + "/days", json={"date": "2027-03-02", "expectedRevision": 1}).raise_for_status()
        self.assertEqual(self.listed(undated["id"]), ("2027-03-02", "2027-03-05"))
        detail = self.client.get(path).raise_for_status().json()
        self.assertEqual((detail["startDate"], detail["endDate"]), ("2027-03-02", "2027-03-05"))
        # The dashboard lists the latest trip first, using the same derived start date.
        self.assertEqual([row["title"] for row in self.client.get("/api/trips").json()],
                         ["Undated", "Four-day itinerary"])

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

    def test_activity_day_part_is_independent_of_start_time(self):
        day = self.trip()["days"][0]
        endpoint = self.path + f'/days/{day["id"]}/activities'
        response = self.client.post(endpoint, json={"title": "Flexible dinner", "time": "08:30", "dayPart": "evening"})
        self.assertEqual(response.status_code, 201, response.text)
        saved = self.trip()
        activity = saved["days"][0]["activities"][0]
        self.assertEqual((activity["dayPart"], activity["time"]), ("evening", "08:30"))
        edit = {"title": "Flexible dinner", "time": "", "expectedRevision": saved["revision"]}
        self.client.put(endpoint + "/" + activity["id"], json=edit).raise_for_status()
        after = self.trip()
        activity = after["days"][0]["activities"][0]
        self.assertEqual((activity["dayPart"], activity["time"]), ("evening", ""))
        self.client.put(endpoint + "/" + activity["id"], json={
            **edit, "expectedRevision": after["revision"], "dayPart": None,
        }).raise_for_status()
        self.assertIsNone(self.trip()["days"][0]["activities"][0]["dayPart"])

    def test_itinerary_columns_keep_values_on_rename_and_require_confirmed_removal(self):
        from uuid import uuid4
        first, second = str(uuid4()), str(uuid4())
        before = self.trip()
        day = before["days"][0]["id"]
        endpoint = self.path + "/columns"
        columns = [
            {"id": first, "label": "Meeting time", "kind": "time", "options": []},
            {"id": second, "label": "Priority", "kind": "select", "options": ["High", "Low"]},
        ]

        def save(definitions, revision, confirmed=None):
            return self.client.put(endpoint, json={
                "columns": definitions, "expectedRevision": revision, "confirmRemovedIds": confirmed or [],
            })

        self.assertEqual(save(columns, before["revision"]).status_code, 200)
        activities = self.path + f"/days/{day}/activities"
        invalid = self.client.post(activities, json={"title": "Wrong time", "customValues": {first: "26:30"}})
        self.assertEqual(invalid.status_code, 422)
        values = {first: "07:30", second: "High"}
        activity = self.client.post(activities, json={"title": "Morning meeting", "customValues": values})
        self.assertEqual(activity.status_code, 201, activity.text)
        self.assertEqual(activity.json()["customValues"], values)
        current = self.trip()
        changed = [{**columns[1], "label": "Importance"}, columns[0]]
        self.assertEqual(save(changed, current["revision"]).status_code, 200)
        renamed = self.trip()
        self.assertEqual(renamed["columns"], changed)
        self.assertEqual(renamed["days"][0]["activities"][0]["customValues"], values)
        dropped_choice = [{**changed[0], "options": ["Low"]}, changed[1]]
        self.assertEqual(save(dropped_choice, renamed["revision"]).status_code, 422)
        self.assertEqual(save(changed[1:], renamed["revision"]).status_code, 422)
        self.assertEqual(save(changed[1:], current["revision"], [second]).status_code, 409)
        self.assertEqual(self.trip(), renamed)
        self.assertEqual(save(changed[1:], renamed["revision"], [second]).status_code, 200)
        finished = self.trip()
        self.assertEqual(finished["columns"], changed[1:])
        self.assertEqual(finished["days"][0]["activities"][0]["customValues"], {first: "07:30"})
