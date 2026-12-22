"""Local Playwright + real HTTP/database smoke of the new day controls.

Default mode uses fixture identity; TRIPPLAN_QA_REAL_AUTH=1 uses disposable Supabase.
Only run against loopback services and synthetic data, never a live instance.
"""
import os
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("TRIPPLAN_BROWSER_QA_BASE", "http://127.0.0.1:5173")
assert urlsplit(BASE).hostname == "127.0.0.1"
EVIDENCE = Path(os.environ["TRIPPLAN_BROWSER_EVIDENCE"])
REAL_AUTH = os.getenv("TRIPPLAN_QA_REAL_AUTH") == "1"

PROFILES = (
    ("desktop-en", 1280, 720, "en-US", {
        "add": "Add day", "settings": "Day settings", "day": "Day", "save": "Save",
        "add_activity": "Add activity", "activity": "Activity title", "edit": "Edit activity",
        "save_activity": "Save activity", "delete_activity": "Delete activity", "date_missing": "No date set",
        "delete_day": "Delete day 5 and its activities", "delete": "Confirm deletion", "cancel": "Cancel", "all": "All days",
        "settings_trip": "Trip settings", "save_trip": "Save settings", "clock": "By clock time", "grouped": "By time of day", "sign_in": "Sign in", "password": "Password",
        "columns": "Manage columns", "add_column": "Add column", "save_columns": "Save columns",
        "column_type": "Column type", "column_name": "Column name", "column_options": "Options, one per line",
        "remove_column": "Remove column", "move_up": "Move up",
    }),
    ("mobile-vi", 390, 844, "vi-VN", {
        "add": "Thêm ngày", "settings": "Cài đặt ngày", "day": "Ngày", "save": "Lưu",
        "add_activity": "Thêm hoạt động", "activity": "Tên hoạt động", "edit": "Sửa hoạt động",
        "save_activity": "Lưu hoạt động", "delete_activity": "Xóa hoạt động", "date_missing": "Chưa đặt ngày",
        "delete_day": "Xóa ngày 5 và các hoạt động trong ngày", "delete": "Xác nhận xóa", "cancel": "Hủy", "all": "Tất cả ngày",
        "settings_trip": "Cài đặt chuyến đi", "save_trip": "Lưu cài đặt", "clock": "Theo giờ", "grouped": "Theo buổi", "sign_in": "Đăng nhập", "password": "Mật khẩu",
        "columns": "Quản lý cột", "add_column": "Thêm cột", "save_columns": "Lưu cột",
        "column_type": "Loại cột", "column_name": "Tên cột", "column_options": "Mỗi lựa chọn một dòng",
        "remove_column": "Xóa cột", "move_up": "Di chuyển lên",
    }),
)


def real_owner_api(playwright, page, labels):
    import jwt
    from time import time
    provider = os.environ["TRIPPLAN_SUPABASE_AUTH_URL"]
    assert urlsplit(provider).hostname == "127.0.0.1"
    service = jwt.encode({"role": "service_role", "exp": int(time()) + 300},
                         os.environ["GOTRUE_JWT_SECRET"], algorithm="HS256")
    email, password = f"{uuid4().hex}@example.test", "TripQA-" + uuid4().hex
    admin = playwright.request.new_context(extra_http_headers={"Authorization": "Bearer " + service})
    try:
        response = admin.post(provider + "/admin/users", data={"email": email, "password": password, "email_confirm": True})
        assert response.ok, f"Synthetic user creation returned {response.status}"
    finally:
        admin.dispose()
    page.goto(BASE, wait_until="domcontentloaded", timeout=90000)
    page.get_by_role("button", name=labels["sign_in"], exact=True).click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Email", exact=True).fill(email)
    dialog.get_by_label(labels["password"], exact=True).fill(password)
    with page.expect_response(lambda response: response.url == BASE + "/auth/v1/token?grant_type=password"
                              and response.status == 200) as result:
        dialog.get_by_role("button", name=labels["sign_in"], exact=True).click()
    return playwright.request.new_context(
        extra_http_headers={"Authorization": "Bearer " + result.value.json()["access_token"]},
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

        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(page_url)
        expect(page.get_by_role("heading", name="Bốn ngày ở Đà Lạt")).to_be_visible()
        expect(page.get_by_text("Cầu Đất", exact=True)).to_be_visible()
        map_link = page.get_by_role("link", name="View map" if width >= 500 else "Xem bản đồ", exact=True)
        expect(map_link).to_have_attribute("target", "_blank")
        assert urlsplit(map_link.get_attribute("href")).hostname == "www.google.com"
        button = lambda key: page.get_by_role("button", name=labels[key], exact=True)
        dialog = page.get_by_role("dialog")

        def open_tools():
            toggle = page.get_by_role("button", name="Công cụ lịch trình" if width < 500 else "Itinerary tools", exact=True)
            if toggle.get_attribute("aria-expanded") == "false":
                toggle.click()

        button("all").click()
        expect(page.get_by_text("Tuyền Lâm", exact=True)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.screenshot(path=EVIDENCE / f"{name}-all-days.png", full_page=True, animations="disabled")

        button("add").click()
        expect(dialog).to_be_visible()
        dialog.locator("input[type=date]").fill("")
        page.screenshot(path=EVIDENCE / f"{name}-add-day.png", animations="disabled")
        dialog.get_by_role("button", name=labels["add"], exact=True).click()
        expect(dialog).to_have_count(0)
        expect(page.get_by_text(labels["date_missing"], exact=True).filter(visible=True)).to_be_visible()
        day = api.get(endpoint).json()["days"][-1]
        assert day["date"] is None

        button("add_activity").click()
        expect(dialog).to_be_visible()
        dialog.locator("#activity-title").fill("Chợ đêm · added without date")
        dialog.locator("#activity-day-part").select_option("evening")
        dialog.get_by_role("button", name=labels["add_activity"], exact=True).click()
        expect(page.get_by_text("Chợ đêm · added without date", exact=True)).to_be_visible()

        if width < 500:
            open_tools()
        button("settings").click()
        dialog.get_by_label(labels["day"] + " 5", exact=True).fill("2027-02-19")
        button("save").click()
        expect(dialog).to_have_count(0)
        expect(page.get_by_text("Chợ đêm · added without date", exact=True)).to_be_visible()
        saved = api.get(endpoint).json()["days"][-1]
        assert saved["id"] == day["id"] and saved["date"] == "2027-02-19"
        assert saved["activities"][0]["dayPart"] == "evening" and saved["activities"][0]["time"] == ""
        page.reload()
        expect(page.get_by_text("Cầu Đất", exact=True)).to_be_visible()
        button("all").click()
        expect(page.get_by_text("Chợ đêm · added without date", exact=True)).to_be_visible()

        added_row = page.locator("li").filter(has_text="Chợ đêm · added without date")

        def edit_added():
            if width < 768:
                added_row.get_by_role("button", name="Thao tác: Chợ đêm · added without date", exact=True).click()
            added_row.get_by_role("button", name=labels["edit"], exact=True).click()

        def delete_added():
            if width < 768:
                added_row.get_by_role("button", name="Thao tác: Chợ đêm · added without date", exact=True).click()
            added_row.get_by_role("button", name=labels["delete_activity"], exact=True).click()

        edit_added()
        expect(button("delete_activity")).to_have_count(0)
        button("cancel").click()
        delete_added()
        button("cancel").click()
        expect(page.get_by_text("Chợ đêm · added without date", exact=True)).to_be_visible()
        delete_added()
        button("delete").click()
        expect(page.get_by_text("Chợ đêm · added without date", exact=True)).to_have_count(0)

        # The only empty day is the added day, which remains after activity deletion.
        if width < 500:
            open_tools()
        button("settings").click()
        dialog.get_by_role("checkbox", name=labels["delete_day"], exact=True).check()
        button("save").click()
        button("delete").click()
        expect(dialog).to_have_count(0)
        assert [item["id"] for item in api.get(endpoint).json()["days"]] == [item["id"] for item in trip["days"]]
        expect(page.get_by_text("Tuyền Lâm", exact=True)).to_be_visible()

        open_tools()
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

        open_tools()
        button("columns").click()
        button("add_column").click()
        dialog.get_by_label(labels["column_name"] + " 1", exact=True).fill("Meeting point")
        button("add_column").click()
        dialog.get_by_label(labels["column_name"] + " 2", exact=True).fill("Priority")
        dialog.get_by_label(labels["column_type"] + " 2", exact=True).select_option("select")
        dialog.get_by_label(labels["column_options"], exact=True).fill("High\nLow")
        dialog.get_by_role("button", name=labels["move_up"] + " 2", exact=True).click()
        button("save_columns").click()
        expect(dialog).to_have_count(0)
        table = page.locator("[data-itinerary-grid]")
        expect(table).to_be_visible()
        names = api.get(endpoint).json()["columns"]
        assert [column["label"] for column in names] == ["Priority", "Meeting point"]
        if width < 500:
            assert table.evaluate("(element) => element.scrollWidth > element.clientWidth")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        table.get_by_role("button", name=labels["edit"], exact=True).click()
        dialog.get_by_label("Priority", exact=True).select_option("High")
        dialog.get_by_label("Meeting point", exact=True).fill("Booking lobby")
        button("save_activity").click()
        expect(dialog).to_have_count(0)
        page.reload()
        expect(table.get_by_text("Booking lobby", exact=True)).to_be_attached()
        table.get_by_text("Booking lobby", exact=True).scroll_into_view_if_needed()
        page.screenshot(path=EVIDENCE / f"{name}-custom-columns.png", animations="disabled")
        table.get_by_role("button", name=labels["columns"] + ": Meeting point", exact=True).click()
        dialog.get_by_label(labels["column_name"] + " 2", exact=True).fill("Pickup")
        button("save_columns").click()
        expect(dialog).to_have_count(0)
        expect(table.get_by_text("Booking lobby", exact=True)).to_be_attached()
        table.get_by_role("button", name=labels["columns"] + ": Pickup", exact=True).click()
        dialog.get_by_role("button", name=labels["remove_column"], exact=True).nth(1).click()
        button("save_columns").click()
        expect(dialog.get_by_role("status")).to_contain_text("Pickup")
        button("cancel").click()
        expect(table.get_by_text("Booking lobby", exact=True)).to_be_attached()
        table.get_by_role("button", name=labels["columns"] + ": Pickup", exact=True).click()
        dialog.get_by_role("button", name=labels["remove_column"], exact=True).nth(1).click()
        button("save_columns").click()
        button("delete").click()
        expect(dialog).to_have_count(0)
        expect(table.get_by_text("Booking lobby", exact=True)).to_have_count(0)
        expect(table.get_by_text("High", exact=True)).to_be_attached()
        button("grouped").click()
        expect(button("grouped")).to_have_attribute("aria-pressed", "true")
        expect(table.get_by_text("High", exact=True)).to_be_attached()
        button("clock").click()
        expect(button("clock")).to_have_attribute("aria-pressed", "true")
        expect(table.get_by_text("High", exact=True)).to_be_attached()

        share = api.post(endpoint + "/share-link").json()["key"]
        viewer = browser.new_context(viewport={"width": width, "height": height}, locale=locale)
        with_view = viewer.new_page()
        with_view.goto(f"{page_url}#key={share}")
        expect(with_view.get_by_text("Cầu Đất", exact=True)).to_be_visible()
        expect(with_view.get_by_role("button", name=labels["add"], exact=True)).to_have_count(0)
        expect(with_view.get_by_role("button", name=labels["columns"], exact=True)).to_have_count(0)
        expect(with_view.get_by_text("High", exact=True)).to_be_attached()
        expect(with_view.get_by_role("button", name=labels["edit"], exact=True)).to_have_count(0)
        viewer.close()
        assert not errors, errors
        print(f"PASS {name}: four-day overflow, add undated, edit date, reload, cancel/confirm deletion, saved defaults, day part, custom columns and viewer controls")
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
