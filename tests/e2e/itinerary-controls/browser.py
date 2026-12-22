"""Real API + browser check for the itinerary Map and Notes controls."""
from os import environ
from pathlib import Path
from runpy import run_path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

suite = run_path(str(Path(__file__).resolve().parent.parent / "itinerary-settings/browser.py"))
origin = suite["BASE"]
expect.set_options(timeout=15000)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=environ["TRIPPLAN_CHROMIUM_PATH"], args=["--no-sandbox"])
    for width, height in ((1280, 720), (390, 844)):
        ctx = browser.new_context(viewport=dict(width=width, height=height), has_touch=width < 500, reduced_motion="reduce")
        ctx.add_init_script("localStorage.setItem('tripplan-language','vi')")
        page = ctx.new_page()
        api = suite["real_owner_api"](pw, page, {"sign_in": "Đăng nhập", "password": "Mật khẩu"})
        try:
            response = api.post(origin + "/api/trips", data={
                "title": "Tokyo & Kyoto · 4 ngày", "startDate": "2026-07-18", "endDate": "2026-07-21",
            })
            assert response.ok
            data = response.json()
            path = "/trips/" + data["id"]
            activities = [
                ("10:30", "Đến nơi và nhận phòng", "Shibuya", "Nhận phòng sau 14:00."),
                ("14:00", "Dạo quanh đền Meiji", "Harajuku", "Mang nước và ô."),
                ("18:30", "Ăn tối", "Shinjuku", "Hẹn trước cửa ga."),
            ]
            for index, day in enumerate(data["days"]):
                for time, title, place, note in activities:
                    assert api.post(origin + f"/api{path}/days/{day['id']}/activities", data={
                        "title": title if index == 0 else f"{title} · {index + 1}", "location": place, "time": time, "notes": note,
                    }).ok
            page.goto(origin + path, wait_until="domcontentloaded")
            expect(page.get_by_role("heading", name=data["title"], exact=True)).to_be_visible()
            tools = page.get_by_role("button", name="Công cụ lịch trình", exact=True)
            settings = page.get_by_role("button", name="Cài đặt chuyến đi", exact=True)
            expect(tools).to_be_visible()
            expect(tools).to_have_attribute("aria-expanded", "false")
            expect(settings).not_to_be_visible()
            if width >= 768:
                day_settings = page.get_by_role("button", name="Cài đặt ngày", exact=True)
                add_day = page.get_by_role("button", name="Thêm ngày", exact=True)
                expect(day_settings).to_be_visible()
                assert abs(day_settings.bounding_box()["y"] - add_day.bounding_box()["y"]) < 2
                assert page.locator("section").filter(has=page.get_by_text("Đến nơi và nhận phòng", exact=True)).last.bounding_box()["y"] < 460
            else:
                assert tools.bounding_box()["height"] >= 44
            tools.press("Enter")
            expect(tools).to_have_attribute("aria-expanded", "true")
            expect(settings).to_be_visible()
            expect(page.get_by_role("button", name="Nhập Excel", exact=True)).to_be_visible()
            settings.press("Enter")
            dialog = page.get_by_role("dialog")
            expect(dialog.get_by_role("heading", name="Cài đặt chuyến đi", exact=True)).to_be_visible()
            page.keyboard.press("Escape")
            expect(settings).to_be_focused()
            tools.press("Enter")
            expect(settings).not_to_be_visible()
            action = page.get_by_role("link", name="Xem bản đồ", exact=True).first
            expect(action).to_be_visible()
            url = urlsplit(action.get_attribute("href"))
            assert url.hostname == "www.google.com" and parse_qs(url.query)["query"] == ["Shibuya"]
            expect(action).to_have_attribute("target", "_blank")
            notes = page.get_by_text("Nhận phòng sau 14:00.", exact=True).first
            disclosure = page.get_by_role("button", name="Ghi chú", exact=True).first
            expect(notes).not_to_be_visible()
            disclosure.press("Enter")
            expect(notes).to_be_visible()
            expect(disclosure).to_have_attribute("aria-expanded", "true")
            disclosure.click()
            expect(notes).not_to_be_visible()
            if width < 500:
                for control in (action, disclosure):
                    assert control.bounding_box()["height"] >= 44
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            page.screenshot(path=Path(environ["TRIPPLAN_QA_EVIDENCE"]) / f"itinerary-grouped-{width}.png", animations="disabled")
            page.get_by_role("button", name="Theo giờ", exact=True).click()
            expect(disclosure).to_be_visible()
            page.screenshot(path=Path(environ["TRIPPLAN_QA_EVIDENCE"]) / f"itinerary-clock-{width}.png", animations="disabled")
        finally:
            api.dispose()
            ctx.close()
        print(f"PASS itinerary controls {width}×{height}", flush=True)
