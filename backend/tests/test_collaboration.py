from concurrent.futures import ThreadPoolExecutor
from threading import Event
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

import psycopg
from fastapi.testclient import TestClient
from psycopg.errors import RaiseException

from pg_fixture import create_schema
from tripplan.main import create_app
from tripplan.migrate import VERSIONS, migrate, status
from tripplan.repositories.database import PostgresDatabase

TRIP = {"title": "Sharing trip", "startDate": "2027-02-26", "endDate": "2027-03-01"}


class IdentityFixture:
    def __init__(self):
        self.ids = {name: uuid4() for name in ("owner", "editor", "other")}
        self.emails = {name: name + "@example.test" for name in self.ids}
        self.names = {}

    def user_id(self, token):
        return self.ids.get(token)

    def principal(self, token):
        from tripplan.models.collaboration import Principal
        return Principal(self.ids[token], self.emails[token], **({"display_name": self.names[token]} if token in self.names else {})) if token in self.ids else None


class CollaborationTests(TestCase):
    def setUp(self):
        self.identities = IdentityFixture()
        self.dsn = create_schema(self)
        self.client = self.enterContext(TestClient(
            create_app(self.dsn, identity=self.identities),
            base_url="http://localhost", client=("127.0.0.1", 0),
        ))
        self.owner = {"Authorization": "Bearer owner"}
        self.editor = {"Authorization": "Bearer editor"}
        self.other = {"Authorization": "Bearer other"}
        created = self.client.post("/api/trips", json=TRIP, headers=self.owner)
        self.assertEqual(created.status_code, 201)
        self.trip_id = created.json()["id"]
        self.path = f"/api/trips/{self.trip_id}"
        self.day = self.path + "/days/2027-02-26/activities"

    def grant(self, email=" Editor@EXAMPLE.TEST "):
        return self.client.post(self.path + "/editors", json={"email": email}, headers=self.owner)

    def test_roster_link_preserves_member_and_enforces_scope(self):
        def add_member(trip, name):
            current = self.client.get(trip, headers=self.owner).raise_for_status().json()
            return self.client.post(trip + "/members", headers=self.owner, json={
                "name": name, "phone": "0700000000", "expectedRevision": current["revision"],
            }).raise_for_status().json()

        member = add_member(self.path, "An")
        other_trip = self.client.post("/api/trips", json=TRIP, headers=self.owner).raise_for_status().json()
        foreign = add_member("/api/trips/" + other_trip["id"], "Outside")
        endpoint = self.path + "/editors"
        address = "editor@example.test"
        invalid = self.client.post(endpoint, headers=self.owner, json={
            "email": address, "rosterMemberId": foreign["id"],
        })
        self.assertEqual(invalid.status_code, 422)
        self.assertEqual(self.client.get(endpoint, headers=self.owner).json(), [])
        linked = self.client.post(endpoint, headers=self.owner, json={
            "email": address, "rosterMemberId": member["id"],
        }).raise_for_status().json()
        self.assertEqual(linked, [{"email": address, "status": "pending", "rosterMemberId": member["id"]}])
        duplicate = self.client.post(endpoint, headers=self.owner, json={
            "email": "other@example.test", "rosterMemberId": member["id"],
        })
        self.assertEqual(duplicate.status_code, 422)
        active = self.client.get(self.path, headers=self.editor).raise_for_status().json()
        self.assertEqual(active["members"], [member])
        self.assertEqual(self.client.post(endpoint, headers=self.editor, json={
            "email": "other@example.test", "rosterMemberId": None,
        }).status_code, 404)
        key = self.client.post(self.path + "/share-link", headers=self.owner).json()["key"]
        public = self.client.get(self.path, headers={**self.other, "X-Trip-View-Key": key}).json()
        self.assertEqual(public["members"][0]["phone"], "")
        self.assertNotIn(address, str(public))
        self.client.request("DELETE", endpoint, json={"email": address}, headers=self.owner).raise_for_status()
        self.assertEqual(self.client.get(self.path, headers=self.editor).status_code, 404)
        self.assertEqual(self.client.get(self.path, headers=self.owner).json()["members"], [member])

    def test_new_roster_row_is_created_once_on_verified_activation(self):
        self.identities.names["editor"] = "Verified Display"
        endpoint = self.path + "/editors"
        self.client.post(endpoint, headers=self.owner, json={
            "email": "editor@example.test", "rosterMemberId": None,
        }).raise_for_status()
        before = self.client.get(self.path, headers=self.owner).json()
        self.assertEqual(before["members"], [])
        with ThreadPoolExecutor(max_workers=2) as callers:
            self.assertEqual(list(callers.map(lambda _: self.client.get(self.path, headers=self.editor).status_code, range(2))), [200, 200])
        after = self.client.get(self.path, headers=self.owner).json()
        self.assertEqual(len(after["members"]), 1)
        self.assertEqual(after["members"][0]["name"], "Verified Display")
        self.assertEqual(after["revision"], before["revision"] + 1)
        self.assertEqual(self.client.get(endpoint, headers=self.owner).json()[0]["rosterMemberId"], after["members"][0]["id"])

    def test_remove_roster_row_unlinks_but_never_revokes_account(self):
        before = self.client.get(self.path, headers=self.owner).json()
        member = self.client.post(self.path + "/members", headers=self.owner, json={
            "name": "Temporary contact", "expectedRevision": before["revision"],
        }).raise_for_status().json()
        route = self.path + "/editors"
        self.client.post(route, headers=self.owner, json={
            "email": "editor@example.test", "rosterMemberId": member["id"],
        }).raise_for_status()
        db = PostgresDatabase(self.dsn)
        with self.assertRaisesRegex(RaiseException, "discard editor roster links"):
            migrate(db, 15, downgrade_only=True)
        self.assertEqual(status(db), VERSIONS)
        revision = self.client.get(self.path, headers=self.editor).raise_for_status().json()["revision"]
        self.client.request("DELETE", self.path + "/members/" + member["id"], headers=self.owner, json={
            "expectedRevision": revision, "confirm": True,
        }).raise_for_status()
        self.assertEqual(self.client.get(self.path, headers=self.editor).json()["access"], "editor")
        self.assertEqual(self.client.get(route, headers=self.owner).json(), [{"email": "editor@example.test", "status": "active"}])
        self.assertEqual(migrate(db, 15, downgrade_only=True), VERSIONS[:15])
        self.assertEqual(migrate(db, 16), tuple(range(1, 17)))
        self.assertEqual(migrate(db, VERSIONS[-1]), VERSIONS)

    def test_verified_matching_account_activates_pending_grant_and_can_edit(self):
        granted = self.grant()
        self.assertEqual(granted.status_code, 200)
        self.assertEqual(granted.json(), [{"email": "editor@example.test", "status": "pending"}])
        self.assertEqual(self.client.get(self.path, headers=self.other).status_code, 404)
        self.assertEqual(self.client.get(self.path, headers=self.editor).json()["access"], "editor")
        self.assertEqual(self.client.get(self.path + "/editors", headers=self.owner).json()[0]["status"], "active")
        listed = self.client.get("/api/trips", headers=self.editor).json()
        self.assertEqual([(trip["id"], trip["access"]) for trip in listed], [(self.trip_id, "editor")])
        self.assertEqual(self.client.post(self.day, headers=self.editor, json={"title": "Editor activity"}).status_code, 201)
        self.assertEqual(self.client.put(self.path + "/columns", headers=self.editor, json={
            "columns": [{"id": str(uuid4()), "label": "Editor may add", "kind": "text"}],
            "expectedRevision": 1,
        }).status_code, 200)
        self.assertEqual(self.client.post(self.path + "/share-link", headers=self.editor).status_code, 404)
        self.assertEqual(self.client.get(self.path + "/editors", headers=self.editor).status_code, 404)

    def test_revoke_removes_access_and_does_not_rebind_to_another_account(self):
        self.grant().raise_for_status()
        self.client.get(self.path, headers=self.editor).raise_for_status()
        self.identities.emails["editor"] = "new@example.test"
        self.identities.emails["other"] = "editor@example.test"
        self.assertEqual(self.client.get(self.path, headers=self.other).status_code, 404)
        self.assertEqual(self.client.get(self.path, headers=self.editor).json()["access"], "editor")
        revoked = self.client.request("DELETE", self.path + "/editors", json={"email": "editor@example.test"}, headers=self.owner)
        self.assertEqual(revoked.status_code, 200)
        self.assertEqual(self.client.get(self.path, headers=self.editor).status_code, 404)
        self.assertEqual(self.client.get("/api/trips", headers=self.editor).json(), [])
        self.assertEqual(self.client.post(self.day, headers=self.editor, json={"title": "Denied"}).status_code, 404)

    def test_current_link_is_view_only_and_rotation_invalidates_first(self):
        key = self.client.post(self.path + "/share-link", headers=self.owner).json()["key"]
        viewer = {**self.other, "X-Trip-View-Key": key}
        self.assertEqual(self.client.get(self.path, headers=viewer).json()["access"], "viewer")
        self.assertEqual(self.client.get("/api/trips", headers=viewer).json(), [])
        self.assertEqual(self.client.post(self.day, headers=viewer, json={"title": "Denied"}).status_code, 404)
        self.assertEqual(self.client.put(self.path + "/columns", headers=viewer, json={
            "columns": [{"id": str(uuid4()), "label": "Viewer cannot add", "kind": "text"}],
            "expectedRevision": 0,
        }).status_code, 404)
        self.assertEqual(self.client.get(self.path, headers=self.owner).json()["columns"], [])
        self.client.post(self.path + "/share-link", headers=self.owner).raise_for_status()
        self.assertEqual(self.client.get(self.path, headers=viewer).status_code, 404)

    def test_pending_editor_cannot_activate_twice_on_simultaneous_reads(self):
        self.grant().raise_for_status()
        with ThreadPoolExecutor(max_workers=2) as pool:
            paths = [self.path, "/api/trips"]
            results = list(pool.map(lambda path: self.client.get(path, headers=self.editor), paths))
        self.assertEqual([r.status_code for r in results], [200, 200])
        self.assertEqual(len(results[1].json()), 1)
        self.assertEqual(self.client.get(self.path + "/editors", headers=self.owner).json(),
                         [{"email": "editor@example.test", "status": "active"}])


    def test_revocation_committed_while_writer_waits_is_applied_under_the_trip_lock(self):
        self.grant().raise_for_status()
        self.client.get(self.path, headers=self.editor).raise_for_status()
        repository = self.client.app.state.itinerary.repository
        add = repository.add_activity
        reached = Event()

        def at_repository(*args, **kwargs):
            reached.set()
            return add(*args, **kwargs)

        with ThreadPoolExecutor(max_workers=1) as pool, patch.object(repository, "add_activity", at_repository):
            with psycopg.connect(self.dsn) as conn:
                conn.execute("SELECT id FROM trips WHERE id = %s FOR UPDATE", (self.trip_id,))
                conn.execute("DELETE FROM trip_editor_grants WHERE trip_id = %s", (self.trip_id,))
                queued = pool.submit(self.client.post, self.day, headers=self.editor, json={"title": "Must not persist"})
                self.assertTrue(reached.wait(5), "The competing write should reach the repository")
            self.assertEqual(queued.result(timeout=10).status_code, 404)
        self.assertEqual(self.client.get(self.path, headers=self.owner).json()["days"][0]["activities"], [])

    def test_granted_editor_can_manage_roster_but_loses_write_access_on_revocation(self):
        self.grant().raise_for_status()
        trip = self.client.get(self.path, headers=self.editor).raise_for_status().json()
        member = self.client.post(self.path + "/members", headers=self.editor, json={
            "name": "An", "phone": "0700000000", "expectedRevision": trip["revision"],
        }).raise_for_status().json()
        latest = self.client.get(self.path, headers=self.editor).raise_for_status().json()
        self.assertEqual(latest["members"], [member])
        self.client.request("DELETE", self.path + "/editors", headers=self.owner, json={
            "email": "editor@example.test",
        }).raise_for_status()
        owner = self.client.get(self.path, headers=self.owner).raise_for_status().json()
        response = self.client.put(self.path + "/members/" + member["id"], headers=self.editor, json={
            "name": "Not saved", "expectedRevision": owner["revision"],
        })
        self.assertEqual(response.status_code, 404)
        self.assertEqual(self.client.get(self.path, headers=self.owner).json()["members"], [member])

    def test_editor_workspace_writes_are_revoked_and_never_exposed_to_unrelated_users(self):
        self.grant().raise_for_status()
        snapshot = self.client.get(self.path, headers=self.editor).raise_for_status().json()
        draft = {
            "kind": "lodging", "sectionId": None,
            "values": {"name": "Nhà Thông", "location": "Đà Lạt", "phone": "0900000001"},
            "expectedRevision": snapshot["revision"],
        }
        endpoint = self.path + "/section-entries"
        self.assertEqual(self.client.post(endpoint, headers=self.other, json=draft).status_code, 404)
        created = self.client.post(endpoint, headers=self.editor, json=draft).raise_for_status().json()
        self.assertEqual(created["access"], "editor")
        entry = created["sectionData"]["entries"][0]
        self.client.request("DELETE", self.path + "/editors", headers=self.owner,
                            json={"email": "editor@example.test"}).raise_for_status()
        snapshot = self.client.get(self.path, headers=self.owner).raise_for_status().json()
        self.assertEqual(self.client.request(
            "DELETE", endpoint + "/" + entry["id"], headers=self.editor,
            json={"confirm": True, "expectedRevision": snapshot["revision"]},
        ).status_code, 404)
        self.assertEqual(self.client.get(self.path, headers=self.owner).json()["sectionData"]["entries"], [entry])

    def test_only_owner_can_confirm_current_trip_deletion(self):
        self.grant()
        self.assertEqual(self.client.get(self.path, headers=self.editor).status_code, 200)
        other_trip = self.client.post("/api/trips", json=TRIP, headers=self.owner).json()
        key = self.client.post(self.path + "/share-link", headers=self.owner).json()["key"]
        viewer = {"X-Trip-View-Key": key}
        self.assertEqual(self.client.get(self.path, headers=viewer).status_code, 200)
        self.assertEqual(self.client.post(self.day, json={"title": "Keep this until confirmation"}, headers=self.owner).status_code, 201)
        current = self.client.get(self.path, headers=self.owner).json()["revision"]

        def remove(headers, body):
            return self.client.request("DELETE", self.path, headers=headers, json=body).status_code

        body = {"expectedRevision": current, "confirm": True}
        self.assertEqual(remove(self.editor, body), 404)
        self.assertEqual(remove(self.other, body), 404)
        self.assertEqual(remove(viewer, body), 401)
        self.assertEqual(remove(self.owner, {**body, "confirm": False}), 422)
        self.assertEqual(remove(self.owner, {**body, "expectedRevision": current - 1}), 409)
        self.assertEqual(self.client.get(self.path, headers=self.owner).status_code, 200)
        self.assertEqual(remove(self.owner, body), 204)
        self.assertEqual(self.client.get(self.path, headers=self.owner).status_code, 404)
        self.assertEqual(self.client.get(self.path, headers=viewer).status_code, 404)
        self.assertEqual(remove(self.owner, body), 404)
        self.assertEqual(self.client.get("/api/trips/" + other_trip["id"], headers=self.owner).status_code, 200)
        self.assertEqual(self.client.get("/api/trips", headers=self.editor).json(), [])
        with psycopg.connect(self.dsn) as conn:
            for table in ("activities", "itinerary_days", "share_links", "trip_editor_grants"):
                self.assertEqual(conn.execute(f"SELECT count(*) FROM {table} WHERE trip_id = %s", (self.trip_id,)).fetchone()[0], 0)
