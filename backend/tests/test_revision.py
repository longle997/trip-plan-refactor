"""Persistence acceptance tests exercise the same HTTP routes as the browser."""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest import TestCase

from fastapi.testclient import TestClient

from tripplan.main import create_app
from pg_fixture import create_schema
from identity_fixture import FixtureIdentity, OWNER_HEADER


class RevisionTests(TestCase):
    def setUp(self):
        self.database = create_schema(self)

    def client(self):
        client = self.enterContext(TestClient(
            create_app(self.database, identity=FixtureIdentity()), base_url="http://localhost", client=("127.0.0.1", 0)
        ))
        client.headers.update(OWNER_HEADER)
        return client

    def test_concurrent_edits_one_wins_and_stale_replace_is_rejected(self):
        owner = self.client()
        peer = self.client()
        created = owner.post("/api/trips", json={
            "title": "Synthetic four days", "startDate": "2027-02-12", "endDate": "2027-02-15",
        })
        created.raise_for_status()
        uri = "/api/trips/" + created.json()["id"]
        for day in created.json()["days"]:
            owner.post(f"{uri}/days/{day['date']}/activities", json={
                "title": day["date"], "time": "09:00",
            }).raise_for_status()
        snapshot = owner.get(uri).json()
        day = snapshot["days"][0]
        item = day["activities"][0]
        endpoint = f"{uri}/days/{day['date']}/activities/{item['id']}"
        self.assertEqual(owner.put(endpoint, json={"title": "Missing revision"}).status_code, 422)
        barrier = Barrier(2)

        def edit(client, title):
            barrier.wait(timeout=5)
            return client.put(endpoint, json={"title": title, "expectedRevision": snapshot["revision"]})

        with ThreadPoolExecutor(2) as pool:
            first, second = pool.submit(edit, owner, "First"), pool.submit(edit, peer, "Second")
            responses = [first.result(timeout=10), second.result(timeout=10)]
        self.assertEqual(sorted(r.status_code for r in responses), [200, 409])
        winner = next(r.json()["title"] for r in responses if r.status_code == 200)
        replace = owner.post(uri + "/itinerary-import", json={
            "mode": "replace", "expectedRevision": snapshot["revision"], "days": [{
                "date": day["date"], "activities": [{"title": "Must not replace edit"}],
                "expectedActivityIds": [item["id"]],
            }],
        })
        self.assertEqual(replace.status_code, 409, replace.text)

        reopened = self.client().get(uri).json()
        self.assertEqual(reopened["revision"], snapshot["revision"] + 1)
        self.assertEqual(reopened["days"][0]["activities"][0]["title"], winner)
        self.assertEqual([len(day["activities"]) for day in reopened["days"]], [1, 1, 1, 1])
