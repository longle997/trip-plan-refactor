"""Local Playwright + real HTTP/database check of the activity form's day selector.

Uses the same environment variables as browser.py. Loopback and synthetic data only.
"""
import os

from playwright.sync_api import expect, sync_playwright

from browser import BASE, EVIDENCE, REAL_AUTH, real_owner_api

PROFILES = (
    ("desktop-en", 1280, 720, "en-US", {
        "day": "Day", "add": "Add activity", "edit": "Edit activity", "save": "Save activity",
        "delete": "Delete activity", "confirm": "Confirm deletion", "actions": "Actions",
        "stale": "The itinerary changed in another window.", "sign_in": "Sign in", "password": "Password",
    }),
    ("mobile-vi", 390, 844, "vi-VN", {
        "day": "Ngày", "add": "Thêm hoạt động", "edit": "Sửa hoạt động", "save": "Lưu hoạt động",
        "delete": "Xóa hoạt động", "confirm": "Xác nhận xóa", "actions": "Thao tác",
        "stale": "Lịch trình đã thay đổi ở cửa sổ khác.", "sign_in": "Đăng nhập", "password": "Mật khẩu",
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
        titles = lambda: [[activity["title"] for activity in day["activities"]] for day in current()["days"]]

        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(BASE + "/trips/" + trip["id"])
        dialog = page.get_by_role("dialog")
        button = lambda key: dialog.get_by_role("button", name=labels[key], exact=True)
        selector = dialog.get_by_role("combobox", name=labels["day"], exact=True)

        def screenshot(label):
            dialog.evaluate("node => Promise.all(node.getAnimations().map(animation => animation.finished))")
            page.screenshot(path=EVIDENCE / f"{name}-{label}.png")

        def row_action(title, key):
            row = page.locator("li, tr").filter(has=page.get_by_text(title, exact=True))
            if width < 768 and row.evaluate("node => node.tagName") == "LI":
                row.get_by_role("button", name=f"{labels['actions']}: {title}", exact=True).click()
            row.get_by_role("button", name=labels[key], exact=True).click()

        page.get_by_role("button", name=labels["add"], exact=True).click()
        expect(selector).to_have_value(trip["days"][0]["id"])
        expect(selector.locator("option")).to_have_count(4)
        expect(selector.locator("option").nth(2)).to_have_text(f"{labels['day']} 3 · 01/01/2027")
        screenshot("add-activity")
        selector.select_option(trip["days"][2]["id"])
        dialog.locator("#activity-title").fill("Hồ Xuân Hương")
        button("add").click()
        expect(dialog).to_have_count(0)
        assert titles() == [[], [], ["Hồ Xuân Hương"], []]
        expect(page.get_by_text("Hồ Xuân Hương", exact=True)).to_have_count(0)

        page.get_by_role("button", name=labels["add"], exact=True).click()
        dialog.locator("#activity-title").fill("Chợ đêm")
        button("add").click()
        expect(page.get_by_text("Chợ đêm", exact=True)).to_be_visible()

        before = current()
        row_action("Chợ đêm", "edit")
        expect(selector).to_have_value(trip["days"][0]["id"])
        expect(button("delete")).to_have_count(0)
        screenshot("edit-activity")
        selector.select_option(trip["days"][2]["id"])
        button("save").click()
        expect(dialog).to_have_count(0)
        expect(page.get_by_text("Chợ đêm", exact=True)).to_have_count(0)
        assert titles() == [[], [], ["Hồ Xuân Hương", "Chợ đêm"], []]
        assert current()["days"][2]["activities"][1]["id"] == before["days"][0]["activities"][0]["id"]

        page.goto(BASE + "/trips/" + trip["id"])
        page.get_by_role("button", name=labels["add"], exact=True).click()
        dialog.locator("#activity-title").fill("Vườn hoa")
        button("add").click()
        row_action("Vườn hoa", "edit")
        assert api.put(endpoint + "/settings", data={
            "title": "Đà Lạt bốn ngày", "itineraryMode": "grouped", "expectedRevision": current()["revision"],
        }).ok
        selector.select_option(trip["days"][1]["id"])
        button("save").click()
        expect(dialog.get_by_role("alert")).to_contain_text(labels["stale"])
        assert titles()[0] == ["Vườn hoa"]
        page.keyboard.press("Escape")

        assert api.put(endpoint + "/columns", data={
            "columns": [{"id": "6f9b6f0e-5d0c-4a55-9d53-0b8d6f1f7a10", "label": "Booking", "kind": "text", "options": []}],
            "expectedRevision": current()["revision"],
        }).ok
        page.reload()
        expect(page.locator("[data-itinerary-grid]")).to_be_visible()
        row_action("Vườn hoa", "delete")
        button("confirm").click()
        expect(dialog).to_have_count(0)
        assert titles() == [[], [], ["Hồ Xuân Hương", "Chợ đêm"], []]
        assert not errors, errors
        print(f"PASS {name}: add to another day, move on edit, stale move, grid row delete")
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
