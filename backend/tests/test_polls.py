from concurrent.futures import ThreadPoolExecutor
from unittest import TestCase
from uuid import uuid4

from fastapi.testclient import TestClient
from psycopg.errors import RaiseException

from pg_fixture import create_schema
from tripplan.main import create_app
from tripplan.migrate import VERSIONS, migrate, status
from tripplan.models.collaboration import Principal
from tripplan.repositories.database import PostgresDatabase


class VerifiedPeople:
    ids = {name: uuid4() for name in ("owner", "editor", "later", "outsider")}

    def principal(self, token):
        return Principal(self.ids[token], f"{token}@example.test") if token in self.ids else None


class PollTests(TestCase):
    def setUp(self):
        self.dsn = create_schema(self)
        self.client = self.enterContext(TestClient(
            create_app(self.dsn, identity=VerifiedPeople()), base_url="http://localhost", client=("127.0.0.1", 0),
        ))
        info = self.client.post("/api/trips", headers=self.headers("owner"), json={
            "title": "Vote for Đà Lạt", "startDate": "2027-02-12", "endDate": "2027-02-15",
        }).raise_for_status().json()
        self.path = f'/api/trips/{info["id"]}'
        self.options = [{"id": str(uuid4()), "name": "Thác"}, {"id": str(uuid4()), "name": "Hồ"}]

    @staticmethod
    def headers(actor):
        return {"Authorization": f"Bearer {actor}"} if actor else {}

    def read(self, actor="owner", **headers):
        return self.client.get(self.path, headers={**self.headers(actor), **headers}).raise_for_status().json()

    def mutate(self, verb, path, actor="owner", **data):
        data["expectedRevision"] = data.get("expectedRevision", self.read()["revision"])
        return self.client.request(verb, self.path + path, json=data, headers=self.headers(actor))

    def draft(self, **overrides):
        return {"title": "Chọn địa điểm", "category": "activity", "options": self.options, **overrides}

    def create(self, **data):
        result = self.mutate("POST", "/polls", **self.draft(**data))
        self.assertEqual(result.status_code, 201, result.text)
        return result.json()["polls"][-1]

    def grant(self, actor):
        return self.client.post(self.path + "/editors", headers=self.headers("owner"),
                                json={"email": f"{actor}@example.test"}).raise_for_status().json()

    def revoke(self, actor):
        return self.client.request("DELETE", self.path + "/editors", headers=self.headers("owner"),
                                   json={"email": f"{actor}@example.test"}).raise_for_status().json()

    @staticmethod
    def route(poll):
        return f'/polls/{poll["id"]}'

    def vote(self, poll, actor, option=0, **data):
        return self.mutate("POST", self.route(poll) + "/ballot", actor=actor,
                           **{"optionId": poll["options"][option]["id"], **data})

    def test_validation_creation_title_lock_and_explicit_owner_reset(self):
        initial = self.read()
        self.assertEqual(initial["sections"][-1], {"id": "polls", "visible": True})
        self.assertEqual(initial["polls"], [])
        for invalid in (
            {"title": " "}, {"title": "x" * 121}, {"category": "other"}, {"options": []},
            {"options": [self.options[0], {**self.options[1], "name": " ThÁc "}]},
            {"options": [self.options[0], {**self.options[1], "id": self.options[0]["id"]}]},
            {"options": [{"id":str(uuid4()),"name":f"Option {i}"} for i in range(101)]},
        ):
            self.assertEqual(self.mutate("POST", "/polls", **self.draft(**invalid)).status_code, 422)
        self.assertEqual(self.read(), initial)
        poll = self.create(title=" Kế hoạch ")
        self.assertEqual(poll["title"], "Kế hoạch")
        self.assertEqual(poll["members"], [
            {"id":poll["myMemberId"],"name":None,"role":"owner","optionId":None},
        ])
        self.assertNotEqual(poll["myMemberId"], str(VerifiedPeople.ids["owner"]))
        self.assertFalse(poll["completed"])
        self.assertFalse(poll["optionsLocked"])
        for invalid in ({"memberId":poll["myMemberId"]}, {"optionId":str(uuid4())}):
            self.assertEqual(self.vote(poll, "owner", **invalid).status_code, 422)
        completed = self.vote(poll, "owner").raise_for_status().json()["polls"][0]
        self.assertTrue(completed["completed"])
        self.assertTrue(completed["optionsLocked"])
        self.assertEqual(self.vote(poll, "owner", option=1).status_code, 409)
        self.assertEqual(self.mutate("PUT", self.route(poll), **self.draft(category="hotel")).status_code, 422)
        self.assertEqual(self.mutate("PUT", self.route(poll), **self.draft(options=list(reversed(self.options)))).status_code, 422)
        renamed = self.mutate("PUT", self.route(poll), **self.draft(title="Đổi tiêu đề")).raise_for_status().json()["polls"][0]
        self.assertEqual(renamed["title"], "Đổi tiêu đề")
        ballot = self.route(poll) + "/ballots/" + poll["myMemberId"]
        self.assertEqual(self.mutate("DELETE", ballot, confirm=1).status_code, 422)
        reset = self.mutate("DELETE", ballot, confirm=True).raise_for_status().json()["polls"][0]
        self.assertFalse(reset["completed"])
        self.assertTrue(reset["optionsLocked"])
        self.assertIsNone(reset["members"][0]["optionId"])
        self.assertEqual(self.mutate("PUT", self.route(poll), **self.draft(category="hotel")).status_code, 422)
        self.vote(poll, "owner", option=1).raise_for_status()
        self.assertEqual(self.mutate("DELETE", self.route(poll), confirm=False).status_code, 422)
        self.assertEqual(self.mutate("DELETE", self.route(poll), confirm=True).raise_for_status().json()["polls"], [])

    def test_incomplete_tracks_active_grants_and_completed_preserves_history(self):
        self.mutate("POST", "/members", name="Roster not a voter").raise_for_status()
        self.grant("editor")
        poll = self.create()
        self.assertEqual([m["role"] for m in poll["members"]], ["owner"])
        before = self.read()["revision"]
        editor = self.read("editor")
        self.assertEqual(editor["revision"], before + 1)
        self.assertEqual([m["role"] for m in editor["polls"][0]["members"]], ["owner", "editor"])
        editor_handle = editor["polls"][0]["myMemberId"]
        self.assertNotEqual(editor_handle, str(VerifiedPeople.ids["editor"]))
        self.assertEqual(self.vote(poll, "owner", expectedRevision=before).status_code, 409)
        self.vote(poll, "owner").raise_for_status()
        self.assertFalse(self.read()["polls"][0]["completed"])
        self.vote(poll, "editor").raise_for_status()
        final = self.read()["polls"][0]
        self.assertTrue(final["completed"])
        self.assertEqual(self.mutate("DELETE", self.route(poll) + "/ballots/" + editor_handle,
                                     actor="editor", confirm=True).status_code, 404)
        self.revoke("editor")
        self.grant("later")
        added = self.read("later")["polls"][0]
        self.assertEqual(added["members"], final["members"])
        self.assertIsNone(added["myMemberId"])
        self.assertEqual(self.vote(poll, "later").status_code, 422)
        self.assertEqual(self.vote(poll, "editor").status_code, 404)
        again = self.mutate("DELETE", self.route(poll) + "/ballots/" + poll["myMemberId"],
                            confirm=True).raise_for_status().json()["polls"][0]
        self.assertTrue(again["optionsLocked"])
        self.assertFalse(again["completed"])
        self.assertEqual([m["role"] for m in again["members"]], ["owner", "editor"])
        self.assertNotIn(editor_handle, [m["id"] for m in again["members"]])
        self.vote(poll, "owner").raise_for_status()
        self.vote(poll, "later").raise_for_status()
        self.assertTrue(self.read()["polls"][0]["completed"])

    def test_revocation_of_unvoted_editor_can_complete_open_poll(self):
        self.grant("editor")
        self.read("editor")
        poll = self.create()
        self.vote(poll, "owner").raise_for_status()
        before = self.read()["revision"]
        self.revoke("editor")
        after = self.read()
        self.assertEqual(after["revision"], before + 1)
        self.assertEqual(len(after["polls"][0]["members"]), 1)
        self.assertTrue(after["polls"][0]["completed"])

    def test_public_snapshot_uses_per_poll_handles_and_no_login_identity(self):
        first, second = self.create(), self.create()
        self.assertNotEqual(first["myMemberId"], second["myMemberId"])
        self.vote(first, "owner").raise_for_status()
        share = self.client.post(self.path + "/share-link", headers=self.headers("owner")).raise_for_status().json()["key"]
        for actor in (None, "outsider"):
            with self.subTest(actor=actor):
                headers = {**self.headers(actor), "X-Trip-View-Key": share}
                viewed = self.client.get(self.path, headers=headers).raise_for_status()
                self.assertNotIn(str(VerifiedPeople.ids["owner"]), viewed.text)
                self.assertNotIn("owner@example.test", viewed.text)
                self.assertEqual(viewed.json()["access"], "viewer")
                poll = viewed.json()["polls"][0]
                self.assertIsNone(poll["myMemberId"])
                self.assertEqual(poll["members"][0]["optionId"], self.options[0]["id"])
                self.assertEqual(self.client.post(self.path + self.route(first) + "/ballot", headers=headers,
                    json={"expectedRevision":viewed.json()["revision"],"optionId":self.options[1]["id"]},
                ).status_code, 401 if actor is None else 404)

    def test_same_revision_concurrent_vote_has_one_winner_and_single_ballot(self):
        poll = self.create()
        revision = self.read()["revision"]
        with ThreadPoolExecutor(max_workers=2) as pool:
            replies = [future.result(timeout=10) for future in [
                pool.submit(self.vote, poll, "owner", option=index, expectedRevision=revision)
                for index in range(2)
            ]]
        self.assertEqual(sorted(reply.status_code for reply in replies), [200, 409])
        self.assertEqual(self.read()["revision"], revision + 1)
        self.assertTrue(self.read()["polls"][0]["completed"])

    def test_migration_guard_will_not_discard_votes(self):
        poll = self.create()
        self.vote(poll, "owner").raise_for_status()
        with self.assertRaisesRegex(RaiseException, "saved polls"):
            migrate(PostgresDatabase(self.dsn), 11)
        self.assertEqual(status(PostgresDatabase(self.dsn))[-1], VERSIONS[-1])
        self.assertTrue(self.read()["polls"][0]["completed"])

    def test_legacy_navigation_appends_polls_without_disturbing_custom_or_saved_order(self):
        from psycopg.types.json import Jsonb

        added = self.mutate("POST", "/custom-sections", title="Việc cần làm", columns=[]).raise_for_status().json()
        custom = added["sectionData"]["customSections"][0]["id"]
        before = [{"id":custom, "visible":False}, {"id":"itinerary", "visible":True},
                  {"id":"transport", "visible":False}, {"id":"members", "visible":True},
                  {"id":"expenses", "visible":True}, {"id":"lodging", "visible":False},
                  {"id":"favorites", "visible":True}]
        poll = {"id":"polls", "visible":True}
        with PostgresDatabase(self.dsn).connect() as conn:
            conn.execute("UPDATE trips SET workspace_sections = %s WHERE id = %s", (Jsonb(before), added["id"]))
        self.assertEqual(self.read()["sections"], [*before, poll])
        revised = list(reversed(before))
        update = self.mutate("PUT", "/sections", sections=revised).raise_for_status().json()
        self.assertEqual(update["sections"], [*revised, poll])
        saved_poll = {**poll, "visible":False}
        self.mutate("PUT", "/sections", sections=[saved_poll, *revised]).raise_for_status()
        self.assertEqual(self.mutate("PUT", "/sections", sections=before).raise_for_status().json()["sections"],
                         [saved_poll, *before])
