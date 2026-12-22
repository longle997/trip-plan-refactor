"""Real local browser regression for itinerary row actions and safe confirmation."""
from os import environ, getenv
from pathlib import Path
from runpy import run_path

from playwright.sync_api import expect, sync_playwright

suite = run_path(str(Path(__file__).resolve().parent.parent / "itinerary-settings/browser.py"))
base = suite["BASE"]
expect.set_options(timeout=15000)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=environ["TRIPPLAN_CHROMIUM_PATH"],
                                 args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width, height in ((1280, 720), (390, 844)):
        if getenv("TRIPPLAN_ROW_VIEWPORT", str(width)) != str(width):
            continue
        mobile = width < 500
        ctx = browser.new_context(viewport={"width": width, "height": height},
                                  has_touch=mobile, reduced_motion="reduce", locale="vi-VN")
        ctx.add_init_script("localStorage.setItem('tripplan-language','vi')")
        page = ctx.new_page()
        api = suite["real_owner_api"](pw, page, {"sign_in": "Đăng nhập", "password": "Mật khẩu"})
        try:
            created = api.post(base + "/api/trips", data={
                "title": "Tokyo & Kyoto · 4 ngày", "startDate": "2026-07-18", "endDate": "2026-07-21",
            })
            assert created.ok
            trip = created.json()
            path = "/trips/" + trip["id"]
            endpoint = base + "/api" + path
            name = "Đến nơi và nhận phòng"
            for index, day in enumerate(trip["days"]):
                assert api.post(endpoint + "/days/" + day["id"] + "/activities", data={
                    "title": name if index == 0 else f"Điểm đến {index + 1}",
                    "time": "10:30", "location": "Shibuya", "notes": "Nhận phòng sau 14:00.",
                }).ok
            for title, time, place in (("Dạo quanh đền Meiji", "14:00", "Harajuku"), ("Ăn tối ở Omoide", "19:00", "Shinjuku")):
                assert api.post(endpoint + "/days/" + trip["days"][0]["id"] + "/activities", data={
                    "title": title, "time": time, "location": place, "notes": "Hoạt động mẫu.",
                }).ok
            page.goto(base + path, wait_until="domcontentloaded")
            row = page.get_by_role("listitem").filter(has=page.get_by_text(name, exact=True))
            expect(row).to_be_visible()
            edit = row.get_by_role("button", name="Sửa hoạt động", exact=True)
            remove = row.get_by_role("button", name="Xóa hoạt động", exact=True)
            toggle = row.get_by_role("button", name=f"Thao tác: {name}", exact=True)
            if mobile:
                expect(edit).not_to_be_visible()
                assert toggle.bounding_box()["height"] >= 44
                expect(toggle).to_have_attribute("aria-expanded", "false")
            else:
                expect(edit).to_be_visible()
                expect(remove).to_be_visible()
                place = row.get_by_text("Shibuya", exact=True).bounding_box()
                map_link = row.get_by_role("link", name="Xem bản đồ", exact=True).bounding_box()
                assert abs((place["y"] + place["height"] / 2) - (map_link["y"] + map_link["height"] / 2)) < 4
            path_out = Path(environ["TRIPPLAN_QA_EVIDENCE"])
            page.screenshot(path=path_out / f"grouped-{width}.png", animations="disabled")
            page.get_by_role("button", name="Theo giờ", exact=True).click()
            page.screenshot(path=path_out / f"clock-{width}.png", animations="disabled")
            page.get_by_role("button", name="Theo buổi", exact=True).click()
            before = api.get(endpoint).json()
            steps = [("Sửa hoạt động", edit), ("Xóa hoạt động", remove), ("Xóa hoạt động", remove)]
            for index, (title, action) in enumerate(steps):
                if mobile:
                    toggle.press("Enter")
                    expect(toggle).to_have_attribute("aria-expanded", "true")
                    assert action.bounding_box()["height"] >= 44
                action.press("Enter")
                dialog = page.get_by_role("dialog")
                expect(dialog.get_by_role("heading", name=title, exact=True)).to_be_visible()
                if index == 0:
                    expect(dialog.locator("#activity-title")).to_have_value(name)
                else:
                    expect(dialog.get_by_text(name, exact=True)).to_be_visible()
                    expect(dialog.get_by_role("button", name="Hủy", exact=True)).to_be_focused()
                    expect(dialog.locator("#activity-title")).to_have_count(0)
                if index < 2:
                    page.keyboard.press("Escape")
                    expect(dialog).to_have_count(0)
                    expect(toggle if mobile else action).to_be_focused()
                    assert api.get(endpoint).json() == before
                else:
                    dialog.get_by_role("button", name="Xác nhận xóa", exact=True).click()
                    expect(dialog).to_have_count(0)
                    expect(row).to_have_count(0)
            after = api.get(endpoint).json()
            assert [day["activities"] for day in after["days"]] == [
                [activity for activity in before["days"][0]["activities"] if activity["title"] != name],
                *(day["activities"] for day in before["days"][1:]),
            ]
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        finally:
            api.dispose()
            ctx.close()
        print(f"PASS itinerary row edit/delete and focus {width}×{height}", flush=True)
