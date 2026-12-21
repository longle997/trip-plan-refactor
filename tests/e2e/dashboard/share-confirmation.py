"""Check that first-time sharing and link replacement are explicit user actions."""
from os import environ
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

suite = run_path(str(Path(__file__).resolve().parent.parent / "itinerary-settings/browser.py"))
origin = suite["BASE"]
expect.set_options(timeout=60000)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=environ["TRIPPLAN_CHROMIUM_PATH"], args=["--no-sandbox"])
    for width, height in ((1280, 720), (390, 844)):
        flags = dict(viewport=dict(width=width, height=height), has_touch=width < 500, reduced_motion="reduce")
        owner = browser.new_context(**flags)
        viewer = browser.new_context(**flags)
        page = owner.new_page()
        page.set_default_timeout(60000)
        owner.add_init_script("localStorage.setItem('tripplan-language','vi')")
        api = suite["real_owner_api"](pw, page, {"sign_in": "Đăng nhập", "password": "Mật khẩu"})
        try:
            response = api.post(origin + "/api/trips", data={
                "title": "Tokyo & Kyoto · 4 ngày", "startDate": "2026-07-18", "endDate": "2026-07-21",
            })
            assert response.ok
            path = "/trips/" + response.json()["id"]
            endpoint = origin + "/api" + path
            page.goto(origin + path, wait_until="domcontentloaded")
            requests = []
            page.on("request", lambda req: requests.append(req) if req.method == "POST" and req.url == endpoint + "/share-link" else None)
            trigger = page.get_by_role("button", name="Chia sẻ chuyến đi", exact=True)
            trigger.click()
            dialog = page.get_by_role("dialog")
            create = dialog.get_by_role("button", name="Tạo liên kết", exact=True)
            confirm = dialog.get_by_role("button", name="Xác nhận tạo liên kết", exact=True)
            field = dialog.get_by_role("textbox", name="Liên kết chỉ xem", exact=True)
            create.click()
            expect(confirm).to_be_visible()
            assert not requests
            expect(field).to_have_count(0)
            page.screenshot(path=Path(environ["TRIPPLAN_QA_EVIDENCE"]) / f"share-confirm-{width}.png", animations="disabled")
            dialog.get_by_role("button", name="Hủy", exact=True).click()
            expect(confirm).to_have_count(0)
            assert not requests
            create.click()
            confirm.click()
            expect(field).to_be_visible()
            link = field.input_value()
            assert urlsplit(link).path == path and len(requests) == 1
            guest = viewer.new_page()
            guest.goto(link, wait_until="domcontentloaded")
            expect(guest.get_by_role("heading", name="Tokyo & Kyoto · 4 ngày", exact=True)).to_be_visible()
            page.reload(wait_until="domcontentloaded")
            trigger.click()
            create.click()
            expect(confirm).to_be_visible()
            assert len(requests) == 1
            guest.reload(wait_until="domcontentloaded")
            expect(guest.get_by_role("heading", name="Tokyo & Kyoto · 4 ngày", exact=True)).to_be_visible()
            confirm.click()
            expect(field).to_be_visible()
            assert len(requests) == 2 and field.input_value() != link
            guest.reload(wait_until="domcontentloaded")
            expect(guest.get_by_role("heading", name="Tokyo & Kyoto · 4 ngày", exact=True)).to_have_count(0)
        finally:
            api.dispose()
            viewer.close()
            owner.close()
        print(f"PASS share confirmation {width}×{height}", flush=True)
