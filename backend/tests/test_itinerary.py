from unittest import TestCase
from uuid import uuid4

from fastapi.testclient import TestClient

from tripplan.main import create_app
from pg_fixture import create_schema
from identity_fixture import FixtureIdentity, OWNER_HEADER
from tripplan.models.itinerary import ActivityDraft, TripDraft
from tripplan.services.itinerary import ItineraryService, NotFound


class ItineraryApiTests(TestCase):
    def setUp(self):
        self.database = create_schema(self)
        self.client = self.enterContext(
            TestClient(create_app(self.database, identity=FixtureIdentity()), base_url="http://localhost", client=("127.0.0.1", 0))
        )
        self.client.headers.update(OWNER_HEADER)

    def create_trip(self, **overrides):
        body = {
            "title": "Đà Lạt bốn ngày",
            "startDate": "2027-02-26",
            "endDate": "2027-03-01",
            **overrides,
        }
        return self.client.post("/api/trips", json=body)

    def test_health_and_initial_list(self):
        self.assertEqual(self.client.get("/api/health").json(), {"status": "ok"})
        self.assertEqual(self.client.get("/api/trips").json(), [])

    def test_create_trip_includes_every_date_and_list_has_only_summary(self):
        response = self.create_trip(title="  Đà Lạt bốn ngày  ")
        self.assertEqual(response.status_code, 201, response.text)
        trip = response.json()
        self.assertEqual(trip["title"], "Đà Lạt bốn ngày")
        self.assertEqual(trip["access"], "owner")
        self.assertEqual(
            [{k: day[k] for k in ("date", "activities")} for day in trip["days"]],
            [{"date": date, "activities": []} for date in [
                "2027-02-26", "2027-02-27", "2027-02-28", "2027-03-01"
            ]],
        )
        self.assertEqual(len({day["id"] for day in trip["days"]}), 4)
        self.assertEqual(self.client.get(f'/api/trips/{trip["id"]}').json(), trip)
        self.assertEqual(self.client.get("/api/trips").json(), [{
            key: trip[key] for key in ("id", "title", "startDate", "endDate", "access", "timeZone")
        }])

    def test_create_trip_can_be_undated_with_a_saved_itinerary_mode(self):
        response = self.client.post("/api/trips", json={"title": "Dates TBD", "itineraryMode": "chronological"})
        self.assertEqual(response.status_code, 201, response.text)
        trip = response.json()
        self.assertIsNone(trip["startDate"])
        self.assertIsNone(trip["endDate"])
        self.assertEqual([day["date"] for day in trip["days"]], [None])
        self.assertEqual(trip["itineraryMode"], "chronological")
        self.assertEqual(self.client.get(f'/api/trips/{trip["id"]}').json(), trip)
        self.assertIsNone(self.client.get("/api/trips").json()[0]["startDate"])

    def test_create_trip_accepts_start_only_and_rejects_end_only_or_invalid_mode(self):
        result = self.client.post("/api/trips", json={"title": "Starting today", "startDate": "2027-02-26"})
        self.assertEqual(result.status_code, 201, result.text)
        trip = result.json()
        self.assertEqual(trip["endDate"], "2027-02-26")
        self.assertEqual([day["date"] for day in trip["days"]], [trip["startDate"]])
        self.assertEqual(trip["itineraryMode"], "grouped")
        for body in ({"endDate": "2027-02-26"}, {"itineraryMode": "other"}):
            self.assertEqual(self.client.post("/api/trips", json={"title": "Invalid", **body}).status_code, 422)

    def test_range_end_inclusive_and_input_validation(self):
        cases = [
            {"title": " "},
            {"title": "x" * 121},
            {"startDate": "2027-02-30"},
            {"startDate": "2027-02-26T00:00:00"},
            {"startDate": 1800000000},
            {"startDate": "2027-03-02"},
            {"endDate": "2028-02-28"},
            {"unexpected": True},
        ]
        for overrides in cases:
            with self.subTest(overrides=overrides):
                self.assertEqual(self.create_trip(**overrides).status_code, 422)
        self.assertEqual(self.client.get("/api/trips").json(), [])
        self.assertEqual(self.create_trip(endDate="2028-02-26").status_code, 201)
        one_day = self.create_trip(startDate="9999-12-31", endDate="9999-12-31")
        self.assertEqual(one_day.status_code, 201)
        self.assertEqual(len(one_day.json()["days"]), 1)
        day, = one_day.json()["days"]
        self.assertEqual(day["date"], "9999-12-31")
        self.assertEqual(day["activities"], [])

    def test_create_edit_and_reopen_persists_with_time_sort_and_day_isolation(self):
        trip_id = self.create_trip().json()["id"]
        api = f"/api/trips/{trip_id}"
        day = f"{api}/days/2027-02-26/activities"
        first = self.client.post(day, json={"title": "  Ăn tối  ", "time": "19:30"})
        self.assertEqual(first.status_code, 201, first.text)
        self.assertEqual(first.json(), {
            "id": first.json()["id"], "title": "Ăn tối", "time": "19:30",
            "location": "", "notes": "", "dayPart": None, "customValues": {},
            "lat": None, "lng": None, "mapUrl": "",
        })
        unscheduled = self.client.post(day, json={"title": "Đi bộ"})
        self.assertEqual(unscheduled.status_code, 201, unscheduled.text)
        coffee = self.client.post(day, json={"title": "Cà phê", "time": "08:10"})
        self.assertEqual(coffee.status_code, 201, coffee.text)
        edited = self.client.put(f'{day}/{first.json()["id"]}', json={
            "title": "  Đi chợ  ", "time": "07:45", "location": "  Chợ Đà Lạt ",
            "notes": " Gặp ở cửa chính ",
            "expectedRevision": self.client.get(api).json()["revision"],
        })
        self.assertEqual(edited.status_code, 200, edited.text)
        self.assertEqual(edited.json(), {
            "id": first.json()["id"], "title": "Đi chợ", "time": "07:45",
            "location": "Chợ Đà Lạt", "notes": "Gặp ở cửa chính", "dayPart": None, "customValues": {},
            "lat": None, "lng": None, "mapUrl": "",
        })
        with TestClient(create_app(self.database, identity=FixtureIdentity()), base_url="http://localhost", client=("127.0.0.1", 0)) as reopened:
            reopened.headers.update(OWNER_HEADER)
            days = reopened.get(api).json()["days"]
            self.assertEqual(days[0]["activities"], [edited.json(), coffee.json(), unscheduled.json()])
            self.assertTrue(all(not day["activities"] for day in days[1:]))

    def test_unknown_resource_and_invalid_activity_do_not_write(self):
        trip_id = self.create_trip().json()["id"]
        api = f"/api/trips/{trip_id}"
        day = f"{api}/days/2027-02-26/activities"
        self.assertEqual(self.client.get(f"/api/trips/{uuid4()}").status_code, 404)
        self.assertEqual(self.client.get("/api/trips/malformed-id").status_code, 422)
        self.assertEqual(self.client.post(f"/api/trips/{uuid4()}/days/2027-02-26/activities", json={"title": "Test"}).status_code, 404)
        self.assertEqual(self.client.post(f"{api}/days/2027-02-25/activities", json={"title": "Test"}).status_code, 404)
        self.assertEqual(self.client.post(f"{api}/days/2027-02-30/activities", json={"title": "Test"}).status_code, 422)
        self.assertEqual(self.client.post(f"{api}/days/2027-02-26T00:00:00/activities", json={"title": "Test"}).status_code, 422)
        self.assertEqual(self.client.put(f"{day}/{uuid4()}", json={"title": "Test", "expectedRevision": 0}).status_code, 404)
        for payload in (
            {"title": " "}, {"title": "Test", "time": "24:00"},
            {"title": "Test", "time": "7:05"}, {"title": "Test", "notes": "x" * 2001},
            {"title": "Test", "location": None}, {"title": "Test", "time": "08:30:00"},
        ):
            with self.subTest(payload=payload):
                self.assertEqual(self.client.post(day, json=payload).status_code, 422)
        self.assertEqual(self.client.get(api).json()["days"][0]["activities"], [])

    def test_activity_cannot_be_edited_on_a_different_day_or_trip(self):
        trip_id = self.create_trip().json()["id"]
        other = self.create_trip(title="Second").json()["id"]
        body = {"title": "Dinner"}
        day = f"/api/trips/{trip_id}/days/2027-02-26/activities"
        activity = self.client.post(day, json=body).json()
        for different_trip, date in ((trip_id, "2027-02-27"), (other, "2027-02-26")):
            result = self.client.put(
                f'/api/trips/{different_trip}/days/{date}/activities/{activity["id"]}', json={**body, "expectedRevision": 0}
            )
            self.assertEqual(result.status_code, 404)
        self.assertEqual(
            self.client.get(f"/api/trips/{trip_id}").json()["days"][0]["activities"], [activity]
        )

    def test_remote_web_origin_cannot_use_local_api(self):
        path = "/api/trips"
        body = {"title": "Example", "startDate": "2027-02-26", "endDate": "2027-03-01"}
        foreign = self.client.post(path, json=body, headers={"Origin": "https://foreign.example"})
        rebinding = self.client.get(path, headers={"Host": "foreign.example"})
        self.assertEqual(foreign.status_code, 403)
        self.assertEqual(rebinding.status_code, 400)
        local = self.client.post(path, json=body, headers={"Origin": "http://127.0.0.1:5173"})
        self.assertEqual(local.status_code, 201, local.text)


class ItineraryServiceTests(TestCase):
    def test_unknown_trip_does_not_call_repository_write(self):
        class MissingTrip:
            def get_trip(self, trip_id):
                return None

            def add_activity(self, *args):
                raise AssertionError("must not write to a missing trip")

        service = ItineraryService(MissingTrip())
        with self.assertRaises(NotFound):
            service.create_activity(
                uuid4(),
                TripDraft.model_validate({
                    "title": "Test", "startDate": "2027-02-26", "endDate": "2027-02-26",
                }).start_date,
                ActivityDraft(title="Café"), uuid4(),
            )
