"""Local Playwright + real HTTP/database check of a trip with no itinerary days.

Uses the same environment variables as browser.py. Loopback and synthetic data only.
"""
import os
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from browser import BASE, EVIDENCE, REAL_AUTH, real_owner_api

PROFILES = (
    ("desktop-en", 1280, 720, "en-US", {
        "settings": "Day settings", "tools": "Itinerary tools", "add_day": "Add day", "add": "Add activity",
        "save": "Save", "confirm": "Confirm deletion", "day": "Day", "empty": "No days in the itinerary yet.",
        "no_date": "No date set", "use": "Use option", "expand": "Expand poll", "days": "Itinerary days",
        "sign_in": "Sign in", "password": "Password",
    }),
    ("mobile-vi", 390, 844, "vi-VN", {
        "settings": "Cài đặt ngày", "tools": "Công cụ lịch trình", "add_day": "Thêm ngày", "add": "Thêm hoạt động",
        "save": "Lưu", "confirm": "Xác nhận xóa", "day": "Ngày", "empty": "Chưa có ngày trong lịch trình.",
        "no_date": "Chưa đặt ngày", "use": "Dùng lựa chọn", "expand": "Mở rộng bình chọn", "days": "Ngày trong lịch trình",
        "sign_in": "Đăng nhập", "password": "Mật khẩu",
    }),
)


def test_profile(playwright, browser, name, width, height, locale, labels):
    owner = browser.new_context(
        viewport={"width": width, "height": height}, locale=locale,
        has_touch=width < 500, extra_http_headers=None if REAL_AUTH else {"Authorization": "Bearer test-only-owner"},
    )
    errors = []
    api = None
    try:
        page = owner.new_page()
        api = real_owner_api(playwright, page, labels) if REAL_AUTH else owner.request
        response = api.post(BASE + "/api/trips", data={
            "title": "Đà Lạt bốn ngày", "startDate": "2026-12-30", "endDate": "2027-01-02",
        })
        assert response.ok, response.text()
        trip = response.json()
        endpoint = BASE + "/api/trips/" + trip["id"]
        current = lambda: api.get(endpoint).json()
        assert api.post(endpoint + f"/days/{trip['days'][0]['id']}/activities", data={"title": "Lunch"}).ok

        page.on("pageerror", lambda error: errors.append(str(error)))
        url = BASE + "/trips/" + trip["id"]
        page.goto(url)
        dialog = page.get_by_role("dialog")
        empty = page.get_by_text(labels["empty"], exact=True)
        add = page.get_by_role("button", name=labels["add"], exact=True)
        add_day = page.get_by_role("button", name=labels["add_day"], exact=True)
        settings = page.get_by_role("button", name=labels["settings"], exact=True)

        def show_settings():
            if width < 500:
                tools = page.get_by_role("button", name=labels["tools"], exact=True)
                if tools.get_attribute("aria-expanded") == "false":
                    tools.click()

        def screenshot(label):
            page.screenshot(path=EVIDENCE / f"{name}-{label}.png", animations="disabled")

        def remove_every_day():
            show_settings()
            settings.click()
            for checkbox in dialog.get_by_role("checkbox").all():
                checkbox.check()
            dialog.get_by_role("button", name=labels["save"], exact=True).click()
            dialog.get_by_role("button", name=labels["confirm"], exact=True).click()
            expect(dialog).to_have_count(0)
            expect(empty).to_be_visible()

        remove_every_day()
        expect(add_day).to_be_focused()
        assert current()["days"] == [] and current()["startDate"] is None
        page.reload()
        expect(empty).to_be_visible()
        show_settings()
        expect(settings).to_be_disabled()
        expect(page.get_by_role("group", name=labels["days"], exact=True)).to_have_count(0)
        expect(page.get_by_text("Lunch", exact=True)).to_have_count(0)
        screenshot("no-days")

        page.goto(BASE)
        card = page.locator(f'a[href="/trips/{trip["id"]}"]')
        expect(card).to_contain_text(labels["no_date"])
        card.click()
        expect(empty).to_be_visible()

        add_day.click()
        expect(dialog.locator("input[type=date]")).to_have_value("")
        dialog.get_by_role("button", name=labels["add_day"], exact=True).click()
        expect(dialog).to_have_count(0)
        expect(empty).to_have_count(0)
        assert [(day["date"], day["activities"]) for day in current()["days"]] == [(None, [])]

        remove_every_day()
        add.click()
        selector = dialog.get_by_role("combobox", name=labels["day"], exact=True)
        expect(selector.locator("option")).to_have_text([f"{labels['day']} 1"])
        dialog.locator("#activity-title").fill("Arrive")
        screenshot("first-activity")
        dialog.get_by_role("button", name=labels["add"], exact=True).click()
        expect(dialog).to_have_count(0)
        expect(page.get_by_text("Arrive", exact=True)).to_be_visible()
        assert [(day["date"], [a["title"] for a in day["activities"]]) for day in current()["days"]] == [(None, ["Arrive"])]

        remove_every_day()
        assert api.post(endpoint + "/polls", data={
            "title": "Where first", "category": "activity",
            "options": [{"id": str(uuid4()), "name": text} for text in ("Vườn Nhật", "Other")],
            "expectedRevision": current()["revision"],
        }).ok
        page.goto(url + "#polls")
        page.reload()
        page.get_by_role("button", name=f"{labels['expand']}: Where first", exact=True).click()
        page.get_by_role("button", name=f"{labels['use']}: Vườn Nhật (Where first)", exact=True).click()
        expect(dialog.locator("#activity-title")).to_have_value("Vườn Nhật")
        dialog.get_by_role("button", name=labels["add"], exact=True).click()
        expect(dialog).to_have_count(0)
        assert [[a["title"] for a in day["activities"]] for day in current()["days"]] == [["Vườn Nhật"]]

        assert not errors, errors
        print(f"PASS {name}: remove every day, empty views, dashboard, add day, first activity, poll option")
    finally:
        if REAL_AUTH and api is not None:
            api.dispose()
        owner.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        EVIDENCE.mkdir(parents=True, exist_ok=True)
        browser = playwright.chromium.launch(
            executable_path=os.getenv("TRIPPLAN_CHROMIUM_PATH"), args=["--no-sandbox", "--disable-dev-shm-usage"],
        )
        for profile in PROFILES:
            test_profile(playwright, browser, *profile)
        browser.close()
