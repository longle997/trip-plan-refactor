from hashlib import sha256
import psycopg
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

from tripplan.main import create_app
from pg_fixture import create_schema


class SessionShareImportTests(TestCase):
    def setUp(self):
        self.db = create_schema(self)
        self.app = create_app(self.db)
        self.owner = self.browser()
        self.viewer = self.browser()

    def browser(self):
        return self.enterContext(TestClient(self.app, base_url="http://localhost", client=("127.0.0.1", 0)))

    def sign_in(self):
        response = self.owner.post("/api/session")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"signedIn": True})
        return response

    def trip(self):
        response = self.owner.post("/api/trips", json={
            "title": "Đà Lạt", "startDate": "2027-01-01", "endDate": "2027-01-04",
        })
        self.assertEqual(response.status_code, 201)
        return "/api/trips/" + response.json()["id"]

    def test_local_demo_session_is_opaque_cookie_and_sign_out_revokes_replay(self):
        self.assertEqual(self.owner.get("/api/session").json(), {"signedIn": False})
        self.assertEqual(self.owner.get("/api/trips").status_code, 401)
        self.assertEqual(self.owner.post("/api/trips", json={
            "title": "Test", "startDate": "2027-01-01", "endDate": "2027-01-02",
        }).status_code, 401)
        response = self.sign_in()
        set_cookie = response.headers["Set-Cookie"]
        self.assertIn("HttpOnly", set_cookie)
        self.assertIn("SameSite=strict", set_cookie)
        self.assertIn("Path=/api", set_cookie)
        self.assertIn("no-store", response.headers["Cache-Control"])
        cookie_header = set_cookie.split(";")[0]
        token = cookie_header.split("=", 1)[1]
        self.assertGreaterEqual(len(token), 40)
        self.assertNotIn(token, response.text)
        with psycopg.connect(self.db) as database:
            data = repr(database.execute("SELECT digest FROM local_sessions").fetchall())
        self.assertNotIn(token, data)
        self.assertIn(sha256(token.encode()).hexdigest(), data)
        self.assertEqual(self.owner.get("/api/session").json(), {"signedIn": True})
        signed_out = self.owner.delete("/api/session")
        self.assertEqual(signed_out.json(), {"signedIn": False})
        self.assertIn("Max-Age=0", signed_out.headers["Set-Cookie"])
        replay = {"Cookie": cookie_header}
        self.assertEqual(self.viewer.get("/api/session", headers=replay).json(), {"signedIn": False})
        self.assertEqual(self.viewer.get("/api/trips", headers=replay).status_code, 401)
        self.assertEqual(self.owner.delete("/api/session").json(), {"signedIn": False})

    def test_foreign_origin_cannot_create_or_destroy_session(self):
        foreign = {"Origin": "https://remote.example"}
        self.assertEqual(self.owner.post("/api/session", headers=foreign).status_code, 403)
        self.sign_in()
        self.assertEqual(self.owner.delete("/api/session", headers=foreign).status_code, 403)
        self.assertEqual(self.owner.get("/api/session").json(), {"signedIn": True})

    def test_configured_frontend_origin_is_the_only_allowed_browser_origin(self):
        with patch.dict("os.environ", {"TRIPPLAN_FRONTEND_ORIGIN": "http://localhost:20123"}):
            app = create_app(self.db)
        with TestClient(app, base_url="http://localhost", client=("127.0.0.1", 0)) as local:
            for origin in ("null", "", "http://localhost:20124", "http://127.0.0.1:20123"):
                with self.subTest(origin=origin):
                    self.assertEqual(local.post("/api/session", headers={"Origin": origin}).status_code, 403)
            local.post("/api/session", headers={"Origin": "http://localhost:20123"}).raise_for_status()
            self.assertEqual(local.get("/api/session").json(), {"signedIn": True})
            local.delete("/api/session").raise_for_status()

    def test_remote_peer_is_denied_even_with_a_loopback_host_header(self):
        with TestClient(
            self.app, base_url="http://127.0.0.1", client=("203.0.113.2", 49210)
        ) as remote:
            self.assertEqual(remote.post("/api/session").status_code, 403)
            self.assertEqual(remote.get("/api/health").status_code, 403)

    def test_viewers_need_current_key_and_cannot_write_any_endpoint(self):
        self.sign_in()
        trip, other_trip = self.trip(), self.trip()
        self.assertEqual(self.owner.get(trip).json()["access"], "owner")
        self.assertEqual(self.viewer.get(trip).status_code, 404)
        first = self.owner.post(trip + "/share-link")
        self.assertEqual(first.status_code, 200)
        key = first.json()["key"]
        self.assertGreaterEqual(len(key), 40)
        self.assertIn("no-store", first.headers["Cache-Control"])
        with psycopg.connect(self.db) as database:
            data = repr(database.execute("SELECT digest FROM share_links").fetchall())
        self.assertNotIn(key, data)
        self.assertIn(sha256(key.encode()).hexdigest(), data)
        header = {"X-Trip-View-Key": key}
        response = self.viewer.get(trip, headers=header)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["access"], "viewer")
        self.assertNotIn(key, response.text)
        self.assertEqual(self.viewer.get(other_trip, headers=header).status_code, 404)
        self.assertEqual(self.viewer.get("/api/trips", headers=header).status_code, 401)
        activity = trip + "/days/2027-01-01/activities"
        self.assertEqual(self.viewer.post(activity, json={"title": "Disallowed"}, headers=header).status_code, 401)
        self.assertEqual(self.viewer.put(activity + f"/{uuid4()}", json={"title": "Disallowed"}, headers=header).status_code, 401)
        self.assertEqual(self.viewer.post(trip + "/share-link", headers=header).status_code, 401)
        self.assertEqual(self.viewer.post(trip + "/itinerary-import", json={
            "mode": "append", "days": [{"date": "2027-01-01", "activities": [{"title": "Disallowed"}]}],
        }, headers=header).status_code, 401)
        key2 = self.owner.post(trip + "/share-link").json()["key"]
        self.assertNotEqual(key, key2)
        self.assertEqual(self.viewer.get(trip, headers=header).status_code, 404)
        self.assertEqual(
            self.viewer.get(trip, headers={"X-Trip-View-Key": key2}).json()["access"], "viewer"
        )

    def test_append_replace_supported_dates_and_persist_after_reopen(self):
        self.sign_in()
        trip = self.trip()
        for day, title in (("2027-01-01", "Morning"), ("2027-01-03", "Keep")):
            self.owner.post(trip + f"/days/{day}/activities", json={"title": title}).raise_for_status()
        output = self.owner.post(trip + "/itinerary-import", json={
            "mode": "append",
            "days": [
                {"date": "2027-01-01", "activities": [{"title": "Night", "time": "19:30"}]},
                {"date": "2027-01-02", "activities": [{"title": "Lunch", "time": "12:30"}]},
            ],
        })
        self.assertEqual(output.status_code, 200, output.text)
        self.assertEqual(output.json()["access"], "owner")
        self.assertEqual(
            [[a["title"] for a in day["activities"]] for day in output.json()["days"]],
            [["Night", "Morning"], ["Lunch"], ["Keep"], []],
        )
        output = self.owner.post(trip + "/itinerary-import", json={
            "mode": "replace",
            "expectedRevision": output.json()["revision"],
            "days": [{"date": "2027-01-01", "activities": [{"title": "Thay mới"}],
                      "expectedActivityIds": list(reversed([
                          row["id"] for row in output.json()["days"][0]["activities"]
                      ]))}],
        })
        self.assertEqual(output.status_code, 200)
        states = [["Thay mới"], ["Lunch"], ["Keep"], []]
        self.assertEqual([[a["title"] for a in d["activities"]] for d in output.json()["days"]], states)
        with TestClient(create_app(self.db), base_url="http://localhost", client=("127.0.0.1", 0)) as reopened:
            reopened.post("/api/session").raise_for_status()
            days = reopened.get(trip).json()["days"]
            self.assertEqual([[a["title"] for a in d["activities"]] for d in days], states)

    def test_invalid_import_rejects_whole_batch_without_changes(self):
        self.sign_in()
        trip = self.trip()
        self.owner.post(trip + "/days/2027-01-01/activities", json={"title": "Keep"}).raise_for_status()
        before = self.owner.get(trip).json()
        valid = {
            "date": "2027-01-01", "activities": [{"title": "Would overwrite"}],
            "expectedActivityIds": [before["days"][0]["activities"][0]["id"]],
        }
        cases = [
            {"mode": "replace", "days": []},
            {"mode": "something-else", "days": [valid]},
            {"mode": "replace", "days": [valid, valid]},
            {"mode": "replace", "days": [valid, {"date": "2027-01-05", "activities": [{"title": "Outside"}], "expectedActivityIds": []}]},
            {"mode": "replace", "days": [valid, {"date": "2027-01-02", "activities": [], "expectedActivityIds": []}]},
            {"mode": "replace", "days": [valid, {"date": "not-a-date", "activities": [{"title": "Bad"}], "expectedActivityIds": []}]},
            {"mode": "replace", "days": [valid, {"date": "2027-01-02", "activities": [{"title": "Bad", "time": "26:30"}], "expectedActivityIds": []}]},
            {"mode": "append", "days": [{"date": "2027-01-01", "activities": [{"title": "Too many"}] * 1001}]},
        ]
        for body in cases:
            if body["mode"] == "replace":
                body["expectedRevision"] = before["revision"]
            with self.subTest(size=len(str(body))):
                response = self.owner.post(trip + "/itinerary-import", json=body)
                self.assertEqual(response.status_code, 422, response.text[:200])
                self.assertEqual(self.owner.get(trip).json(), before)

    def test_import_transaction_rolls_back_if_a_later_insert_fails(self):
        self.sign_in()
        trip = self.trip()
        self.owner.post(trip + "/days/2027-01-01/activities", json={"title": "Keep"}).raise_for_status()
        before = self.owner.get(trip).json()
        with psycopg.connect(self.db) as database:
            database.execute("ALTER TABLE activities ADD CONSTRAINT synthetic_rollback "
                             "CHECK (title <> 'Break on purpose')")
        with self.assertRaises(psycopg.IntegrityError):
            self.owner.post(trip + "/itinerary-import", json={
                "mode": "replace", "expectedRevision": before["revision"], "days": [
                    {"date": "2027-01-01", "activities": [{"title": "Would overwrite"}],
                     "expectedActivityIds": [before["days"][0]["activities"][0]["id"]]},
                    {"date": "2027-01-02", "activities": [{"title": "Break on purpose"}],
                     "expectedActivityIds": []},
                ],
            })
        self.assertEqual(self.owner.get(trip).json(), before)

    def test_replace_rejects_stale_targeted_dates_and_preserves_every_row(self):
        self.sign_in()
        trip = self.trip()
        first, second = [
            self.owner.post(trip + f"/days/{day}/activities", json={"title": title})
            .raise_for_status().json()["id"]
            for day, title in (("2027-01-01", "First"), ("2027-01-02", "Second"))
        ]
        payload = {"mode": "replace", "expectedRevision": self.owner.get(trip).json()["revision"], "days": [
            {"date": "2027-01-01", "activities": [{"title": "Replace first"}],
             "expectedActivityIds": [first]},
            {"date": "2027-01-02", "activities": [{"title": "Replace second"}],
             "expectedActivityIds": [second]},
        ]}
        other_context = self.browser()
        other_context.post("/api/session").raise_for_status()
        added = other_context.post(
            trip + "/days/2027-01-02/activities", json={"title": "Added after preview"}
        ).raise_for_status().json()
        before = self.owner.get(trip).json()
        response = self.owner.post(trip + "/itinerary-import", json=payload)
        self.assertEqual(response.status_code, 409, response.text[:150])
        self.assertEqual(self.owner.get(trip).json(), before)
        # Compare identities, not totals: an equally sized but different list is stale too.
        payload["expectedRevision"] = before["revision"]
        payload["days"][1]["expectedActivityIds"] = [second, str(uuid4())]
        response = self.owner.post(trip + "/itinerary-import", json=payload)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(self.owner.get(trip).json(), before)
        payload["days"][1]["expectedActivityIds"] = [added["id"], second]
        other_context.post(
            trip + "/days/2027-01-03/activities", json={"title": "Outside the replacement"}
        ).raise_for_status()
        response = self.owner.post(trip + "/itinerary-import", json=payload)
        self.assertEqual(response.status_code, 409)
        payload["expectedRevision"] = self.owner.get(trip).json()["revision"]
        response = self.owner.post(trip + "/itinerary-import", json=payload)
        self.assertEqual(response.status_code, 200, response.text[:150])
        self.assertEqual(
            [[activity["title"] for activity in day["activities"]] for day in response.json()["days"]],
            [["Replace first"], ["Replace second"], ["Outside the replacement"], []],
        )

    def test_replace_requires_ids_and_append_requires_omission(self):
        self.sign_in()
        trip = self.trip()
        day = {"date": "2027-01-01", "activities": [{"title": "Test"}]}
        path = trip + "/itinerary-import"
        self.assertEqual(self.owner.post(path, json={"mode":"replace", "days":[day]}).status_code, 422)
        self.assertEqual(self.owner.post(path, json={
            "mode":"replace", "expectedRevision":0, "days":[{**day, "expectedActivityIds":None}]
        }).status_code, 422)
        self.assertEqual(self.owner.post(path, json={
            "mode":"append", "days":[{**day, "expectedActivityIds":[]}]
        }).status_code, 422)
        self.assertEqual(self.owner.post(path, json={
            "mode":"append", "days":[{**day, "expectedActivityIds":None}]
        }).status_code, 422)
        self.assertEqual(self.owner.post(path, json={
            "mode":"replace", "expectedRevision":0, "days":[{**day, "expectedActivityIds":[]}]
        }).status_code, 200)
