"""Local Playwright + real HTTP/database smoke of the new day controls.

Fixture identity only: this does not claim verification of Supabase sign-in.
Run against the disposable loopback harness, never against a live instance.
"""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("TRIPPLAN_BROWSER_QA_BASE", "http://127.0.0.1:5173")
assert urlsplit(BASE).hostname == "127.0.0.1"
EVIDENCE = Path(os.environ["TRIPPLAN_BROWSER_EVIDENCE"])

PROFILES = (
    ("desktop-en", 1280, 720, "en-US", {
        "add": "Add day", "settings": "Day settings", "date": "Date", "save": "Save day",
        "add_activity": "Add activity", "activity": "Activity title", "edit": "Edit activity",
        "save_activity": "Save activity", "delete_activity": "Delete activity", "date_missing": "No date set",
        "delete_day": "Delete day", "delete": "Confirm deletion", "cancel": "Cancel", "all": "All days",
        "settings_trip": "Trip settings", "save_trip": "Save settings", "clock": "By clock time",
    }),
    ("mobile-vi", 390, 844, "vi-VN", {
        "add": "Thêm ngày", "settings": "Cài đặt ngày", "date": "Ngày", "save": "Lưu ngày",
        "add_activity": "Thêm hoạt động", "activity": "Tên hoạt động", "edit": "Sửa hoạt động",
        "save_activity": "Lưu hoạt động", "delete_activity": "Xóa hoạt động", "date_missing": "Chưa đặt ngày",
        "delete_day": "Xóa ngày", "delete": "Xác nhận xóa", "cancel": "Hủy", "all": "Tất cả ngày",
        "settings_trip": "Cài đặt chuyến đi", "save_trip": "Lưu cài đặt", "clock": "Theo giờ",
    }),
)


def test_profile(browser, name, width, height, locale, labels):
    owner = browser.new_context(
        viewport={"width": width, "height": height}, locale=locale,
        has_touch=width < 500, extra_http_headers={"Authorization": "Bearer test-only-owner"},
    )
    errors = []
    try:
        api = owner.request
        start, end = "2027-02-12", "2027-02-15"
        response = api.post(BASE + "/api/trips", data={"title": "Bốn ngày ở Đà Lạt", "startDate": start, "endDate": end})
        assert response.ok, response.text()
        trip = response.json()
        endpoint = BASE + "/api/trips/" + trip["id"]
        page_url = BASE + "/trips/" + trip["id"]
        for day, title in zip(trip["days"], ("Cầu Đất", "Hồ Xuân Hương", "Datanla", "Tuyền Lâm"), strict=True):
            assert api.post(endpoint + f"/days/{day['id']}/activities", data={
                "title": title, "time": "09:30", "location": "Đà Lạt", "notes": "Synthetic fixture",
            }).ok

        page = owner.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(page_url)
        expect(page.get_by_role("heading", name="Bốn ngày ở Đà Lạt")).to_be_visible()
        expect(page.get_by_text("Cầu Đất", exact=True)).to_be_visible()
        map_link = page.get_by_role("link", name="Đà Lạt", exact=True)
        expect(map_link).to_have_attribute("target", "_blank")
        assert urlsplit(map_link.get_attribute("href")).hostname == "www.google.com"
        button = lambda key: page.get_by_role("button", name=labels[key], exact=True)
        dialog = page.get_by_role("dialog")
        button("all").click()
        expect(page.get_by_text("Tuyền Lâm", exact=True)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.screenshot(path=EVIDENCE / f"{name}-all-days.png", full_page=True, animations="disabled")

        button("add").click()
        expect(dialog).to_be_visible()
        page.screenshot(path=EVIDENCE / f"{name}-add-day.png", animations="disabled")
        button("save").click()
        expect(dialog).to_have_count(0)
        expect(page.get_by_text(labels["date_missing"], exact=True).filter(visible=True)).to_be_visible()
        day = api.get(endpoint).json()["days"][-1]
        assert day["date"] is None

        button("add_activity").click()
        expect(dialog).to_be_visible()
        dialog.locator("#activity-title").fill("Chợ đêm · added without date")
        button("save_activity").click()
        expect(page.get_by_text("Chợ đêm · added without date", exact=True)).to_be_visible()

        button("settings").click()
        dialog.get_by_label(labels["date"], exact=True).fill("2027-02-19")
        button("save").click()
        expect(dialog).to_have_count(0)
        expect(page.get_by_text("Chợ đêm · added without date", exact=True)).to_be_visible()
        saved = api.get(endpoint).json()["days"][-1]
        assert saved["id"] == day["id"] and saved["date"] == "2027-02-19"
        page.reload()
        expect(page.get_by_text("Cầu Đất", exact=True)).to_be_visible()
        button("all").click()
        expect(page.get_by_text("Chợ đêm · added without date", exact=True)).to_be_visible()

        page.locator("li").filter(has_text="Chợ đêm · added without date").get_by_role("button", name=labels["edit"]).click()
        button("delete_activity").click()
        button("cancel").click()
        expect(page.get_by_text("Chợ đêm · added without date", exact=True)).to_be_visible()
        page.locator("li").filter(has_text="Chợ đêm · added without date").get_by_role("button", name=labels["edit"]).click()
        button("delete_activity").click()
        button("delete").click()
        expect(page.get_by_text("Chợ đêm · added without date", exact=True)).to_have_count(0)

        # The only empty day is the added day, which remains after activity deletion.
        last = page.locator("section").filter(has=page.get_by_role("heading", level=3)).last
        last.get_by_role("button", name=labels["settings"], exact=False).click()
        button("delete_day").click()
        button("delete").click()
        expect(dialog).to_have_count(0)
        assert [item["id"] for item in api.get(endpoint).json()["days"]] == [item["id"] for item in trip["days"]]
        expect(page.get_by_text("Tuyền Lâm", exact=True)).to_be_visible()

        button("settings_trip").click()
        dialog.locator("#itinerary-trip-name").fill("Đà Lạt · phiên bản mới")
        dialog.locator("#itinerary-default-mode").select_option("chronological")
        page.screenshot(path=EVIDENCE / f"{name}-trip-settings.png", animations="disabled")
        button("save_trip").click()
        expect(page.get_by_role("heading", name="Đà Lạt · phiên bản mới")).to_be_visible()
        expect(button("clock")).to_have_attribute("aria-pressed", "true")
        page.reload()
        expect(page.get_by_role("heading", name="Đà Lạt · phiên bản mới")).to_be_visible()
        expect(button("clock")).to_have_attribute("aria-pressed", "true")

        share = api.post(endpoint + "/share-link").json()["key"]
        viewer = browser.new_context(viewport={"width": width, "height": height}, locale=locale)
        with_view = viewer.new_page()
        with_view.goto(f"{page_url}?key={share}")
        expect(with_view.get_by_text("Cầu Đất", exact=True)).to_be_visible()
        expect(with_view.get_by_role("button", name=labels["add"], exact=True)).to_have_count(0)
        expect(with_view.get_by_role("button", name=labels["edit"], exact=True)).to_have_count(0)
        viewer.close()
        assert not errors, errors
        print(f"PASS {name}: four-day overflow, add undated, edit date, reload, cancel/confirm deletion saved trip defaults and viewer controls")
    finally:
        owner.close()


with sync_playwright() as playwright:
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    browser = playwright.chromium.launch(
        executable_path=os.getenv("TRIPPLAN_CHROMIUM_PATH"), args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    for profile in PROFILES:
        test_profile(browser, *profile)
    browser.close()
