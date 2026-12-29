from unittest import TestCase
from uuid import uuid4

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

    def save_days(self, path=None, *, dates=None, removed=(), **body):
        path = path or self.path
        trip = self.client.get(path).raise_for_status().json()
        days = [{"id": day["id"], "date": (dates or {}).get(day["id"], day["date"])}
                for day in trip["days"] if day["id"] not in removed]
        return self.client.put(path + "/days", json={
            "days": days, "removedDayIds": list(removed), "confirm": bool(removed),
            "expectedRevision": trip["revision"], **body,
        })

    def test_add_undated_day_then_set_its_date_without_changing_its_id(self):
        before = self.trip()
        response = self.client.post(self.path + "/days", json={"date": None, "expectedRevision": before["revision"]})
        self.assertEqual(response.status_code, 201)
        added = self.trip()
        self.assertEqual(len(added["days"]), 5)
        day = added["days"][-1]
        self.assertIsNone(day["date"])
        response = self.save_days(dates={day["id"]: "2027-02-18"})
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
        self.save_days(path, dates={undated["days"][0]["id"]: "2027-03-05"}).raise_for_status()
        self.assertEqual(self.listed(undated["id"]), ("2027-03-05", "2027-03-05"))
        self.client.post(path + "/days", json={"date": "2027-03-02", "expectedRevision": 1}).raise_for_status()
        self.assertEqual(self.listed(undated["id"]), ("2027-03-02", "2027-03-05"))
        detail = self.client.get(path).raise_for_status().json()
        self.assertEqual((detail["startDate"], detail["endDate"]), ("2027-03-02", "2027-03-05"))
        # The dashboard lists the latest trip first, using the same derived start date.
        self.assertEqual([row["title"] for row in self.client.get("/api/trips").json()],
                         ["Undated", "Four-day itinerary"])

    def test_revising_date_preserves_activity_and_stale_settings_do_not_remove_it(self):
        before = self.trip()
        day = before["days"][0]
        self.assertIn("id", day, "Every persisted itinerary day needs a stable ID.")
        # Existing date-based clients should still resolve a dated row.
        created = self.client.post(self.path + "/days/2027-02-12/activities", json={"title": "Keep after date edit"})
        self.assertEqual(created.status_code, 201)
        stale = self.save_days(removed=(day["id"],), expectedRevision=before["revision"])
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(self.save_days(dates={day["id"]: "2027-02-11"}).status_code, 200)
        after = self.trip()
        self.assertEqual(after["days"][0]["activities"][0]["id"], created.json()["id"])
        self.assertEqual(after["days"][0]["date"], "2027-02-11")

    def test_day_removal_requires_confirmation_and_only_removes_target_activities(self):
        first, second, *_ = self.trip()["days"]
        for day in (first, second):
            self.client.post(self.path + f'/days/{day["id"]}/activities', json={"title": day["date"]}).raise_for_status()
        before = self.trip()
        self.assertEqual(self.save_days(removed=(first["id"],), confirm=False).status_code, 422)
        self.assertEqual(self.trip(), before)
        self.assertEqual(self.save_days(removed=(first["id"],)).status_code, 200)
        after = self.trip()
        self.assertEqual(len(after["days"]), 3)
        self.assertEqual(after["days"][0]["id"], second["id"])
        self.assertEqual(after["days"][0]["activities"][0]["title"], second["date"])

    def test_one_save_swaps_clears_and_removes_without_moving_activities(self):
        first, second, third, fourth = self.trip()["days"]
        for day in (first, second, third):
            self.client.post(self.path + f'/days/{day["id"]}/activities', json={"title": day["date"]}).raise_for_status()
        before = self.trip()
        response = self.save_days(removed=(fourth["id"],), dates={
            first["id"]: second["date"], second["id"]: first["date"], third["id"]: None,
        })
        self.assertEqual(response.status_code, 200)
        after = self.trip()
        self.assertEqual(after["revision"], before["revision"] + 1)
        self.assertEqual([day["id"] for day in after["days"]], [first["id"], second["id"], third["id"]])
        self.assertEqual([day["date"] for day in after["days"]], [second["date"], first["date"], None])
        self.assertEqual([day["activities"] for day in after["days"]], [day["activities"] for day in before["days"][:3]])
        # A removed day's date is free for another day in the same save.
        self.assertEqual(self.save_days(removed=(first["id"],), dates={third["id"]: second["date"]}).status_code, 200)

    def test_rejected_day_settings_change_nothing(self):
        before = self.trip()
        first, second, *_ = before["days"]
        ids = [day["id"] for day in before["days"]]
        current = [{"id": day["id"], "date": day["date"]} for day in before["days"]]
        for name, kwargs in (
            ("duplicate date", {"dates": {first["id"]: second["date"]}}),
            ("date already used", {"dates": {first["id"]: "2027-02-20", second["id"]: "2027-02-20"}}),
            ("omitted day", {"days": current[1:]}),
            ("unknown day", {"days": [*current, {"id": str(uuid4()), "date": None}]}),
            ("day kept and removed", {"days": current, "removedDayIds": [first["id"]], "confirm": True}),
            ("removal without confirmation", {"removed": tuple(ids), "confirm": False}),
        ):
            with self.subTest(name):
                self.assertEqual(self.save_days(**kwargs).status_code, 422)
                self.assertEqual(self.trip(), before)
        anonymous = self.client.put(self.path + "/days", headers={"Authorization": ""}, json={
            "days": current, "expectedRevision": before["revision"],
        })
        self.assertEqual(anonymous.status_code, 401)

    def test_every_day_can_be_removed_after_confirmation(self):
        day = self.trip()["days"][0]["id"]
        self.client.post(self.path + f"/days/{day}/activities", json={"title": "Lunch"}).raise_for_status()
        before = self.trip()
        ids = tuple(item["id"] for item in before["days"])
        self.assertEqual(self.save_days(removed=ids, expectedRevision=before["revision"] - 1).status_code, 409)
        self.assertEqual(self.trip(), before)
        self.save_days(removed=ids).raise_for_status()
        after = self.trip()
        self.assertEqual((after["days"], after["startDate"], after["endDate"]), ([], None, None))
        self.assertEqual(after["revision"], before["revision"] + 1)
        self.assertEqual(self.listed(after["id"]), (None, None))
        self.client.post(self.path + "/days", json={"date": None, "expectedRevision": after["revision"]}).raise_for_status()
        self.assertEqual([(item["date"], item["activities"]) for item in self.trip()["days"]], [(None, [])])

    def test_removing_every_day_keeps_linked_expenses_without_the_link(self):
        day = self.trip()["days"][0]["id"]
        activity = self.client.post(self.path + f"/days/{day}/activities", json={"title": "Lunch"}).raise_for_status().json()
        member = self.client.post(self.path + "/members", json={
            "name": "An", "phone": "0999999999", "expectedRevision": self.trip()["revision"],
        }).raise_for_status().json()
        self.client.post(self.path + "/expenses", json={
            "title": "Lunch bill", "amount": "10", "date": "2027-02-12", "payerId": member["id"], "splitMode": "all",
            "participantIds": [], "activityId": activity["id"], "expectedRevision": self.trip()["revision"],
        }).raise_for_status()
        self.save_days(removed=tuple(item["id"] for item in self.trip()["days"])).raise_for_status()
        expense, = self.trip()["finance"]["expenses"]
        self.assertEqual((expense["title"], expense["activityId"]), ("Lunch bill", None))

    def test_first_activity_of_a_trip_without_days_creates_an_undated_day(self):
        endpoint = self.path + "/activities"
        revision = self.trip()["revision"]
        refused = self.client.post(endpoint, json={"title": "Has days already", "expectedRevision": revision})
        self.assertEqual(refused.status_code, 422)
        self.save_days(removed=tuple(item["id"] for item in self.trip()["days"])).raise_for_status()
        before = self.trip()
        body = {"title": "Arrive", "time": "09:00", "expectedRevision": before["revision"]}
        self.assertEqual(self.client.post(endpoint, headers={"Authorization": ""}, json=body).status_code, 401)
        self.assertEqual(self.client.post(endpoint, json={**body, "expectedRevision": revision}).status_code, 409)
        self.assertEqual(self.client.post(endpoint, json={**body, "title": ""}).status_code, 422)
        self.assertEqual(self.trip(), before)
        created = self.client.post(endpoint, json=body)
        self.assertEqual(created.status_code, 201, created.text)
        after = self.trip()
        self.assertEqual(after["revision"], before["revision"] + 1)
        self.assertEqual([(item["date"], [a["title"] for a in item["activities"]]) for item in after["days"]],
                         [(None, ["Arrive"])])

    def test_editing_an_activity_can_move_it_to_another_day(self):
        first, second = self.trip()["days"][:2]
        source = self.path + f'/days/{first["id"]}/activities'
        moved = self.client.post(source, json={"title": "Move me", "time": "09:00"}).raise_for_status().json()
        self.client.post(self.path + f'/days/{second["id"]}/activities',
                         json={"title": "Already there", "time": "09:00"}).raise_for_status()
        before = self.trip()

        def move(day_id, revision):
            return self.client.put(source + "/" + moved["id"], json={
                "title": "Moved", "time": "09:00", "dayId": day_id, "expectedRevision": revision,
            })

        other = self.client.post("/api/trips", json={"title": "Other"}).raise_for_status().json()
        self.assertEqual(move(other["days"][0]["id"], before["revision"]).status_code, 404)
        self.assertEqual(move(second["id"], before["revision"] - 1).status_code, 409)
        self.assertEqual(self.trip(), before)
        move(second["id"], before["revision"]).raise_for_status()
        after = self.trip()
        self.assertEqual(after["revision"], before["revision"] + 1)
        self.assertEqual(after["days"][0]["activities"], [])
        self.assertEqual([(a["id"] == moved["id"], a["title"]) for a in after["days"][1]["activities"]],
                         [(False, "Already there"), (True, "Moved")])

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
        self.assertIsNone(updated.get("timeZone"))
        self.assertEqual(updated["days"], before["days"])
        zoned = self.client.put(endpoint, json={
            "title": "Revised itinerary", "itineraryMode": "chronological",
            "timeZone": "Asia/Ho_Chi_Minh", "expectedRevision": updated["revision"],
        }).raise_for_status().json()
        self.assertEqual(zoned["timeZone"], "Asia/Ho_Chi_Minh")
        self.assertEqual(self.client.put(endpoint, json={
            "title": "Revised itinerary", "itineraryMode": "chronological",
            "timeZone": "Not/AZone", "expectedRevision": zoned["revision"],
        }).status_code, 422)
        kept = self.client.put(endpoint, json={
            "title": "Revised itinerary", "itineraryMode": "grouped",
            "expectedRevision": zoned["revision"],
        }).raise_for_status().json()
        self.assertEqual(kept["timeZone"], "Asia/Ho_Chi_Minh")
        self.assertEqual(kept["itineraryMode"], "grouped")
        self.assertEqual(self.client.put(endpoint, json={
            "title": "Stale title", "itineraryMode": "grouped", "expectedRevision": before["revision"],
        }).status_code, 409)
        self.assertEqual(self.trip(), kept)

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
