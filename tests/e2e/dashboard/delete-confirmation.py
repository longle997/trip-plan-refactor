"""Owner-only deletion confirmation against synthetic local trips."""
from os import environ
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

suite = run_path(str(Path(__file__).resolve().parent.parent / "itinerary-settings/browser.py"))
origin = suite["BASE"]
expect.set_options(timeout=45000)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=environ["TRIPPLAN_CHROMIUM_PATH"], args=["--no-sandbox"])
    for width, height in ((1280, 720), (390, 844)):
        owner = browser.new_context(viewport=dict(width=width, height=height), has_touch=width < 500, reduced_motion="reduce")
        owner.add_init_script("localStorage.setItem('tripplan-language','vi')")
        page = owner.new_page()
        page.set_default_timeout(45000)
        api = suite["real_owner_api"](pw, page, {"sign_in": "Đăng nhập", "password": "Mật khẩu"})
        try:
            title = "Khám phá Đà Lạt bốn ngày"
            response = api.post(origin + "/api/trips", data={
                "title": title, "startDate": "2026-12-30", "endDate": "2027-01-02",
            })
            assert response.ok
            path = "/trips/" + response.json()["id"]
            endpoint = origin + "/api" + path
            page.goto(origin + path, wait_until="domcontentloaded")
            expect(page.get_by_role("heading", name=title, exact=True)).to_be_visible()
            if width < 640:
                page.get_by_role("button", name="Công cụ lịch trình", exact=True).click()
            settings = page.get_by_role("button", name="Cài đặt chuyến đi", exact=True)
            settings.click()
            dialog = page.get_by_role("dialog")
            trigger = dialog.get_by_role("button", name="Xóa chuyến đi", exact=True)
            trigger.click()
            expect(dialog.get_by_role("heading", name="Xóa chuyến đi", exact=True)).to_be_visible()
            cancel = dialog.get_by_role("button", name="Hủy", exact=True)
            expect(cancel).to_be_focused()
            page.screenshot(path=Path(environ["TRIPPLAN_QA_EVIDENCE"]) / f"delete-confirm-{width}.png", animations="disabled")
            cancel.press("Enter")
            expect(dialog.get_by_role("heading", name="Cài đặt chuyến đi", exact=True)).to_be_visible()
            expect(trigger).to_be_focused()
            assert api.get(endpoint).status == 200
            trigger.click()
            with page.expect_response(lambda res: res.url == endpoint and res.request.method == "DELETE", timeout=45000) as removed:
                dialog.get_by_role("button", name="Xóa chuyến đi", exact=True).click()
            assert removed.value.status == 204
            page.wait_for_url(origin + "/", wait_until="domcontentloaded")
            assert urlsplit(page.url).path == "/"
            expect(page.get_by_text(title, exact=True)).to_have_count(0)
            assert api.get(endpoint).status == 404
        finally:
            api.dispose()
            owner.close()
        print(f"PASS deletion confirmation {width}×{height}", flush=True)
