"""Create one synthetic four-day trip through the running local API.

For disposable Supabase projects only. Signs in with a synthetic account that
already exists and is confirmed; the password is read from a prompt or from
TRIPPLAN_SEED_PASSWORD, never from the command line.
"""
import os
from getpass import getpass

import httpx

API = os.environ.get("TRIPPLAN_API_URL", "http://127.0.0.1:8000")
WEB = os.environ.get("TRIPPLAN_FRONTEND_ORIGIN", "http://127.0.0.1:5173")

DAYS = (
    (("09:00", "Đến Đà Lạt và nhận phòng", "Khách sạn mẫu"), ("18:30", "Chợ đêm", "Chợ Đà Lạt")),
    (("08:00", "Dạo quanh hồ Xuân Hương", "Hồ Xuân Hương"), ("14:00", "Vườn hoa thành phố", "Vườn hoa")),
    (("07:30", "Đồi chè Cầu Đất", "Cầu Đất"), ("", "Cà phê tự do", "")),
    (("10:00", "Trả phòng và về nhà", "Bến xe"),),
)


def main() -> None:
    auth_url = os.environ["TRIPPLAN_SUPABASE_AUTH_URL"].rstrip("/")
    public_key = os.environ["TRIPPLAN_SUPABASE_PUBLIC_KEY"]
    email = os.environ.get("TRIPPLAN_SEED_EMAIL") or input("Synthetic account email: ").strip()
    password = os.environ.get("TRIPPLAN_SEED_PASSWORD") or getpass("Password: ")

    signed_in = httpx.post(auth_url + "/token?grant_type=password", headers={"apikey": public_key},
                           json={"email": email, "password": password}, timeout=15)
    signed_in.raise_for_status()
    headers = {"Authorization": "Bearer " + signed_in.json()["access_token"]}

    with httpx.Client(base_url=API, headers=headers, timeout=15, trust_env=False) as api:
        trip = api.post("/api/trips", json={
            "title": "Đà Lạt bốn ngày (synthetic)", "startDate": "2026-12-30", "endDate": "2027-01-02",
        }).raise_for_status().json()
        path = "/api/trips/" + trip["id"]
        for day, activities in zip(trip["days"], DAYS, strict=True):
            for time, title, location in activities:
                api.post(path + f"/days/{day['id']}/activities",
                         json={"title": title, "time": time, "location": location}).raise_for_status()
        for name in ("Synthetic An", "Synthetic Bình"):
            revision = api.get(path).raise_for_status().json()["revision"]
            api.post(path + "/members", json={
                "name": name, "phone": "0000000000", "expectedRevision": revision,
            }).raise_for_status()

    print(f"Created a synthetic trip. Open {WEB}/trips/{trip['id']}")


if __name__ == "__main__":
    main()
