"""Local Playwright + real HTTP/database check of Add Day, rename and dashboard dates.

Uses the same environment variables as browser.py. Loopback and synthetic data only.
"""
import os

from playwright.sync_api import expect, sync_playwright

from browser import BASE, EVIDENCE, REAL_AUTH, real_owner_api

PROFILES = (
    ("desktop-en", 1280, 720, "en-US", {
        "add": "Add day", "date": "Date · optional", "clear": "Clear date", "cancel": "Cancel",
        "duplicate": "Use an unused date and keep between 1 and 366 itinerary days.",
        "rename": "Edit trip name", "name": "Trip name", "save": "Save",
        "stale": "This trip changed. Close and refresh before editing again.",
        "no_date": "No date set", "sign_in": "Sign in", "password": "Password",
    }),
    ("mobile-vi", 390, 844, "vi-VN", {
        "add": "Thêm ngày", "date": "Ngày · tùy chọn", "clear": "Xóa ngày đã chọn", "cancel": "Hủy",
        "duplicate": "Chọn ngày chưa dùng và giữ lịch trình từ 1 đến 366 ngày.",
        "rename": "Sửa tên chuyến đi", "name": "Tên chuyến đi", "save": "Lưu",
        "stale": "Chuyến đi đã thay đổi. Hãy đóng và tải lại trước khi chỉnh sửa.",
        "no_date": "Chưa đặt ngày", "sign_in": "Đăng nhập", "password": "Mật khẩu",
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
            "title": "Đà Lạt cuối năm", "startDate": "2026-12-30", "endDate": "2026-12-31",
        })
        assert response.ok, response.text()
        trip = response.json()
        endpoint = BASE + "/api/trips/" + trip["id"]
        current = lambda: api.get(endpoint).json()
        dates = lambda: [day["date"] for day in current()["days"]]

        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(BASE + "/trips/" + trip["id"])
        expect(page.get_by_role("heading", level=1, name=trip["title"], exact=True)).to_be_visible()
        dialog = page.get_by_role("dialog")
        add = page.get_by_role("button", name=labels["add"], exact=True)
        date = dialog.get_by_label(labels["date"], exact=True)
        submit = dialog.get_by_role("button", name=labels["add"], exact=True)
        cancel = dialog.get_by_role("button", name=labels["cancel"], exact=True)

        def settled_screenshot(label):
            dialog.evaluate("node => Promise.all(node.getAnimations().map(animation => animation.finished))")
            page.screenshot(path=EVIDENCE / f"{name}-{label}.png")

        add.click()
        expect(dialog.get_by_role("heading", name=labels["add"], exact=True)).to_be_visible()
        expect(date).to_have_value("2027-01-01")
        expect(dialog.get_by_role("button", name=labels["clear"], exact=True)).to_have_count(0)
        settled_screenshot("add-day")
        submit.click()
        expect(dialog).to_have_count(0)
        assert dates() == ["2026-12-30", "2026-12-31", "2027-01-01"]

        add.click()
        expect(date).to_have_value("2027-01-02")
        date.fill("2026-12-30")
        submit.click()
        expect(dialog.get_by_role("alert")).to_have_text(labels["duplicate"])
        cancel.click()
        expect(add).to_be_focused()
        assert len(dates()) == 3

        add.click()
        date.fill("")
        submit.click()
        expect(dialog).to_have_count(0)
        assert dates()[-1] is None
        add.click()
        expect(date).to_have_value("")
        cancel.click()

        rename = page.get_by_role("button", name=labels["rename"], exact=True)
        field = dialog.get_by_role("textbox", name=labels["name"], exact=True)
        save = dialog.get_by_role("button", name=labels["save"], exact=True)
        before = current()
        rename.click()
        expect(dialog.get_by_role("heading", name=labels["rename"], exact=True)).to_be_visible()
        expect(field).to_have_value(before["title"])
        settled_screenshot("rename")
        field.fill("   ")
        expect(save).to_be_disabled()
        field.fill("  Đà Lạt đón năm mới  ")
        save.click()
        expect(dialog).to_have_count(0)
        expect(rename).to_be_focused()
        expect(page.get_by_role("heading", level=1, name="Đà Lạt đón năm mới", exact=True)).to_be_visible()
        after = current()
        assert after["title"] == "Đà Lạt đón năm mới" and after["revision"] == before["revision"] + 1
        unchanged = set(before) - {"title", "revision"}
        assert {key: after[key] for key in unchanged} == {key: before[key] for key in unchanged}
        page.screenshot(path=EVIDENCE / f"{name}-renamed.png")

        rename.click()
        assert api.put(endpoint + "/settings", data={
            "title": "Renamed elsewhere", "itineraryMode": "grouped", "expectedRevision": after["revision"],
        }).ok
        field.fill("Stale overwrite")
        save.click()
        expect(dialog.get_by_role("alert")).to_have_text(labels["stale"])
        cancel.click()
        assert current()["title"] == "Renamed elsewhere"

        response = api.post(BASE + "/api/trips", data={"title": "Undated " + name})
        assert response.ok, response.text()
        undated = response.json()
        page.goto(BASE)
        card = page.locator(f'a[href="/trips/{undated["id"]}"]')
        expect(card).to_contain_text(labels["no_date"])
        page.goto(BASE + "/trips/" + undated["id"])
        add.click()
        expect(date).to_have_value("")
        date.fill("2027-03-05")
        submit.click()
        expect(dialog).to_have_count(0)
        page.goto(BASE)
        expect(card.locator("time")).to_have_attribute("datetime", "2027-03-05")
        expect(card).not_to_contain_text(labels["no_date"])
        page.screenshot(path=EVIDENCE / f"{name}-dashboard.png")

        viewer = browser.new_context(viewport={"width": width, "height": height}, locale=locale)
        view = viewer.new_page()
        share = api.post(endpoint + "/share-link").json()["key"]
        view.goto(f"{BASE}/trips/{trip['id']}#key={share}")
        expect(view.get_by_role("heading", level=1, name="Renamed elsewhere", exact=True)).to_be_visible()
        expect(view.get_by_role("button", name=labels["rename"], exact=True)).to_have_count(0)
        expect(view.get_by_role("button", name=labels["add"], exact=True)).to_have_count(0)
        viewer.close()
        assert not errors, errors
        print(f"PASS {name}: suggested date, duplicate and undated days, title-only rename, stale rename, dashboard date, viewer")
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
