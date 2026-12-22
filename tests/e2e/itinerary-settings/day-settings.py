"""Local Playwright + real HTTP/database check of the multi-day settings dialog.

Uses the same environment variables as browser.py. Loopback and synthetic data only.
"""
import os

from playwright.sync_api import expect, sync_playwright

from browser import BASE, EVIDENCE, REAL_AUTH, real_owner_api

PROFILES = (
    ("desktop-en", 1280, 720, "en-US", {
        "settings": "Day settings", "tools": "Itinerary tools", "day": "Day", "remove": "Delete day {} and its activities",
        "save": "Save", "cancel": "Cancel", "back": "Back", "confirm": "Confirm deletion",
        "duplicate": "Use an unused date and keep between 1 and 366 itinerary days.", "keep": "Keep at least one day.",
        "stale": "This trip changed. Close and refresh before editing again.", "sign_in": "Sign in", "password": "Password",
    }),
    ("mobile-vi", 390, 844, "vi-VN", {
        "settings": "Cài đặt ngày", "tools": "Công cụ lịch trình", "day": "Ngày",
        "remove": "Xóa ngày {} và các hoạt động trong ngày",
        "save": "Lưu", "cancel": "Hủy", "back": "Quay lại", "confirm": "Xác nhận xóa",
        "duplicate": "Chọn ngày chưa dùng và giữ lịch trình từ 1 đến 366 ngày.", "keep": "Giữ lại ít nhất một ngày.",
        "stale": "Chuyến đi đã thay đổi. Hãy đóng và tải lại trước khi chỉnh sửa.", "sign_in": "Đăng nhập", "password": "Mật khẩu",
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
        for number, day in enumerate(trip["days"], 1):
            assert api.post(endpoint + f"/days/{day['id']}/activities", data={"title": f"Synthetic stop {number}"}).ok
        before = current()

        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(BASE + "/trips/" + trip["id"])
        expect(page.get_by_text("Synthetic stop 1", exact=True)).to_be_visible()
        dialog = page.get_by_role("dialog")
        button = lambda key: dialog.get_by_role("button", name=labels[key], exact=True)
        date = lambda number: dialog.get_by_label(f"{labels['day']} {number}", exact=True)
        remove = lambda number: dialog.get_by_role("checkbox", name=labels["remove"].format(number), exact=True)

        def open_settings():
            if width < 500:
                tools = page.get_by_role("button", name=labels["tools"], exact=True)
                if tools.get_attribute("aria-expanded") == "false":
                    tools.click()
            opener = page.get_by_role("button", name=labels["settings"], exact=True)
            opener.click()
            expect(dialog.get_by_role("heading", name=labels["settings"], exact=True)).to_be_visible()
            return opener

        def screenshot(label):
            dialog.evaluate("node => Promise.all(node.getAnimations().map(animation => animation.finished))")
            page.screenshot(path=EVIDENCE / f"{name}-{label}.png")

        opener = open_settings()
        for number, day in enumerate(before["days"], 1):
            expect(date(number)).to_have_value(day["date"])
            expect(remove(number)).not_to_be_checked()
        screenshot("day-settings")
        date(1).fill(before["days"][1]["date"])
        button("save").click()
        expect(dialog.get_by_role("alert")).to_have_text(labels["duplicate"])
        assert current() == before
        button("cancel").click()
        expect(opener).to_be_focused()

        open_settings()
        for number in range(1, 5):
            remove(number).check()
        expect(dialog.get_by_role("alert")).to_have_text(labels["keep"])
        expect(button("save")).to_be_disabled()
        button("cancel").click()

        open_settings()
        date(1).fill(before["days"][1]["date"])
        date(2).fill(before["days"][0]["date"])
        date(3).fill("")
        remove(4).check()
        button("save").dblclick()
        expect(button("confirm")).to_be_visible()
        assert current() == before, "A double click must not confirm the deletion"
        button("back").click()
        button("save").click()
        expect(button("back")).to_be_focused()
        screenshot("day-settings-confirm")
        button("back").click()
        expect(remove(4)).to_be_checked()
        expect(date(1)).to_have_value(before["days"][1]["date"])
        button("save").click()
        button("confirm").click()
        expect(dialog).to_have_count(0)
        after = current()
        assert after["revision"] == before["revision"] + 1
        assert [day["id"] for day in after["days"]] == [day["id"] for day in before["days"][:3]]
        assert [day["date"] for day in after["days"]] == ["2026-12-31", "2026-12-30", None]
        assert [day["activities"] for day in after["days"]] == [day["activities"] for day in before["days"][:3]]
        page.reload()
        expect(page.get_by_text("Synthetic stop 1", exact=True)).to_be_visible()

        open_settings()
        assert api.post(endpoint + "/days", data={"date": None, "expectedRevision": after["revision"]}).ok
        remove(1).check()
        button("save").click()
        button("confirm").click()
        expect(dialog.get_by_role("alert")).to_have_text(labels["stale"])
        expect(button("confirm")).to_be_disabled()
        assert len(current()["days"]) == 4
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        assert not errors, errors
        print(f"PASS {name}: prefilled days, duplicate and last-day guards, confirmed removal, swapped dates, stable ids, stale save")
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
