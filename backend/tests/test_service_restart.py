"""Verify durability across two real FastAPI server processes."""
from contextlib import contextmanager
from os import environ
from socket import socket
from subprocess import Popen, TimeoutExpired
from sys import executable
from tempfile import TemporaryFile
from time import monotonic, sleep
from unittest import TestCase

import httpx

from pg_fixture import create_schema


@contextmanager
def running_api(dsn):
    with socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    with TemporaryFile() as log, httpx.Client(
        base_url=f"http://127.0.0.1:{port}", trust_env=False, timeout=3,
    ) as client:
        process = Popen([
            executable, "-m", "uvicorn", "tripplan.main:create_app", "--factory",
            "--host", "127.0.0.1", "--port", str(port), "--no-proxy-headers",
        ], env={**environ, "TRIPPLAN_DATABASE_URL": dsn}, stdout=log, stderr=log)
        try:
            deadline = monotonic() + 8
            while process.poll() is None and monotonic() < deadline:
                try:
                    if client.get("/api/health").status_code == 200:
                        break
                except httpx.TransportError:
                    pass
                sleep(0.1)
            else:
                log.seek(0)
                raise RuntimeError(log.read().decode(errors="replace"))
            yield process.pid, client
        finally:
            process.terminate()
            try:
                process.wait(timeout=5)
            except TimeoutExpired:
                process.kill()
                process.wait(timeout=5)


class ServiceRestartTests(TestCase):
    def test_four_days_and_edit_survive_process_restart(self):
        access = environ.get("TRIPPLAN_AUTH_TEST_ACCESS_TOKEN")
        if not access:
            self.skipTest("Requires a disposable verified Supabase account")
        bearer = {"Authorization": f"Bearer {access}"}
        dsn = create_schema(self)
        with running_api(dsn) as (first_pid, client):
            client.headers.update(bearer)
            trip = client.post("/api/trips", json={
                "title": "Synthetic four-day restart", "startDate": "2027-02-12", "endDate": "2027-02-15",
            }).raise_for_status().json()
            path = "/api/trips/" + trip["id"]
            items = []
            for index, day in enumerate(trip["days"], 1):
                target = f"{path}/days/{day['date']}/activities"
                activity = client.post(target, json={
                    "title": f"Day {index}", "time": "09:30", "location": "Synthetic place",
                }).raise_for_status().json()
                items.append((target, activity))
            downloaded = client.get(path).raise_for_status().json()
            endpoint, day_four = items[-1]
            client.put(f"{endpoint}/{day_four['id']}", json={
                "title": "Day 4 saved before restart", "time": "16:30", "location": "Synthetic station",
                "notes": "Arrive early", "expectedRevision": downloaded["revision"],
            }).raise_for_status()
            expected = client.get(path).raise_for_status().json()
        with running_api(dsn) as (second_pid, client):
            self.assertNotEqual(first_pid, second_pid)
            client.headers.update(bearer)
            self.assertEqual(client.get("/api/session").raise_for_status().json(), {"signedIn": True})
            actual = client.get(path).raise_for_status().json()
            self.assertEqual(actual, expected)
            self.assertEqual([len(d["activities"]) for d in actual["days"]], [1, 1, 1, 1])
            self.assertEqual(actual["days"][3]["activities"][0]["title"], "Day 4 saved before restart")
