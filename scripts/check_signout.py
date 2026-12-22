"""Check that Supabase Auth rejects an access token once its session is signed out.

TripPlan relies on this: it asks Auth about every token and keeps no session list of
its own. Run it once against a new project with a confirmed test account.
"""
import os
import sys
from getpass import getpass

import httpx


def main() -> None:
    auth_url = os.environ["TRIPPLAN_SUPABASE_AUTH_URL"].rstrip("/")
    public_key = os.environ["TRIPPLAN_SUPABASE_PUBLIC_KEY"]
    email = os.environ.get("TRIPPLAN_SEED_EMAIL") or input("Test account email: ").strip()
    password = os.environ.get("TRIPPLAN_SEED_PASSWORD") or getpass("Password: ")

    with httpx.Client(base_url=auth_url, headers={"apikey": public_key}, timeout=15) as auth:
        failed = False
        for scope in ("local", "global"):
            signed_in = auth.post("/token?grant_type=password", json={"email": email, "password": password})
            signed_in.raise_for_status()
            bearer = {"Authorization": "Bearer " + signed_in.json()["access_token"]}
            auth.get("/user", headers=bearer).raise_for_status()
            auth.post(f"/logout?scope={scope}", headers=bearer).raise_for_status()
            status = auth.get("/user", headers=bearer).status_code
            rejected = status in (401, 403)
            failed |= not rejected
            print(f"{'PASS' if rejected else 'FAIL'}: after sign-out ({scope}) the old token got HTTP {status}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
