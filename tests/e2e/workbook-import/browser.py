"""Text workbook import workflow against disposable, loopback-only services."""
import os
import runpy
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base_fixture = runpy.run_path(str(Path(__file__).resolve().parents[1] / "itinerary-settings" / "browser.py"))
BASE, EVIDENCE = base_fixture["BASE"], base_fixture["EVIDENCE"]
FIXTURES = Path(os.environ["TRIPPLAN_WORKBOOK_FIXTURES"])
expect.set_options(timeout=20000)

PROFILES = (
    ("desktop-en", 1280, 720, "en-US", {
        "sign_in": "Sign in", "password": "Password", "start": "Import Excel", "mode": "Replace",
        "confirm": "I’ve reviewed the included sheets and want to continue.",
        "replace": "Confirm replace", "append": "Confirm append", "row": "row 3",
        "cancel": "Cancel", "reload": "Reload trip", "photos": "1 photo", "receipt": "Receipt", "food": "Food", "close": "Close",
    }),
    ("mobile-vi", 390, 844, "vi-VN", {
        "sign_in": "Đăng nhập", "password": "Mật khẩu", "start": "Nhập Excel", "mode": "Thay thế",
        "confirm": "Tôi đã xem các trang tính sẽ nhập và muốn tiếp tục.",
        "replace": "Xác nhận thay thế", "append": "Xác nhận thêm", "row": "dòng 3",
        "cancel": "Hủy", "reload": "Tải lại chuyến đi", "photos": "1 ảnh", "receipt": "Hóa đơn", "food": "Ăn uống", "close": "Đóng",
    }),
)


def verify(playwright, browser, profile, width, height, locale, labels):
    context = browser.new_context(viewport={"width": width, "height": height}, locale=locale, has_touch=width < 500)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    api = base_fixture["real_owner_api"](playwright, page, labels)
    created = api.post(BASE + "/api/trips", data={"title": "Workbook · synthetic four days",
                       "startDate": "2027-01-11", "endDate": "2027-01-14"})
    assert created.ok, created.status
    trip_id = created.json()["id"]
    endpoint = BASE + "/api/trips/" + trip_id
    page.goto(BASE + "/trips/" + trip_id)
    dialog = page.get_by_role("dialog")

    def reveal_import():
        if width < 500:
            toggle = page.get_by_role("button", name="Công cụ lịch trình" if locale.startswith("vi") else "Itinerary tools", exact=True)
            if toggle.get_attribute("aria-expanded") == "false":
                toggle.tap()

    def pick(name, replace=False):
        reveal_import()
        trigger = page.get_by_role("button", name=labels["start"], exact=True)
        (trigger.tap if width < 500 else trigger.click)()
        expect(dialog).to_be_visible()
        if replace:
            dialog.get_by_role("radio", name=labels["mode"], exact=False).check()
        dialog.locator("input[name=workbook]").set_input_files(FIXTURES / name)
        check = dialog.get_by_role("checkbox", name=labels["confirm"], exact=True)
        expect(check).to_be_visible()
        submit = dialog.get_by_role("button", name=labels["replace" if replace else "append"], exact=True)
        expect(submit).to_be_disabled()
        check.check()
        expect(submit).to_be_enabled()
        return submit

    submit = pick("four-day-with-pictures.xlsx", replace=True)
    for sheet in ("Lịch trình", "Thành viên", "Chi phí", "Khách sạn", "Di chuyển", "Xe thuê", "Check-in", "Ăn uống"):
        expect(dialog.get_by_text(sheet, exact=True)).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    footer_button = submit.bounding_box()
    assert footer_button and footer_button["y"] + footer_button["height"] <= height

    page.screenshot(path=EVIDENCE / f"{profile}-workbook-preview.png", animations="disabled")
    with page.expect_response(lambda r: r.url == endpoint + "/workbook-import") as imported:
        submit.click()
    assert imported.value.ok, imported.value.status
    expect(dialog).to_have_count(0)
    page.reload()
    reveal_import()
    expect(page.get_by_role("button", name=labels["start"], exact=True)).to_be_visible()
    check = api.get(endpoint)
    assert check.ok
    snapshot = check.json()
    assert [len(day["activities"]) for day in snapshot["days"]] == [1, 1, 1, 1]
    assert sorted(member["name"] for member in snapshot["members"]) == ["Test guest", "Test guide"]
    for name in ("Museum passes", "Demo lodge", "Test shuttle", "Demo rental", "Demo viewpoint", "Demo cafe"):
        assert name in str(snapshot), name
    expect(page.get_by_text("Botanical garden", exact=True).filter(visible=True)).to_be_visible()
    page.screenshot(path=EVIDENCE / f"{profile}-workbook-reopened.png", animations="disabled")
    response = api.get(endpoint + "/attachments")
    assert response.ok, response.status
    images = {item["sheet"]: item for item in response.json()}
    assert set(images) == {"hotels", "foodPlaces", "expenses"}

    for section, item, button in (
        ("lodging", "Demo lodge", labels["photos"]),
        ("favorites", "Demo cafe", labels["photos"]),
        ("expenses", "Museum passes", labels["receipt"]),
    ):
        page.goto(BASE + "/trips/" + trip_id + "#" + section)
        if section == "favorites":
            page.get_by_role("button", name=labels["food"], exact=False).filter(visible=True).click()
        page.get_by_role("button", name=f"{button}: {item}", exact=True).filter(visible=True).click()
        picture = dialog.get_by_role("img", name=f"{item} · 1", exact=True)
        expect(picture).to_be_visible()
        assert picture.evaluate("image => image.complete && image.naturalWidth > 0")
        page.screenshot(path=EVIDENCE / f"{profile}-workbook-{section}-picture.png", animations="disabled")
        dialog.get_by_role("button", name=labels["close"], exact=True).click()
        expect(dialog).to_have_count(0)

    key = api.post(endpoint + "/share-link").json()["key"]
    asset = endpoint + "/attachments/" + images["hotels"]["id"]
    guest = browser.new_context()
    try:
        assert guest.request.get(asset).status in (401, 403, 404)
        shared = guest.request.get(asset, headers={"X-Trip-View-Key": key})
        assert shared.ok and shared.headers["content-type"] == "image/png"
        assert api.post(endpoint + "/share-link").ok
        assert guest.request.get(asset, headers={"X-Trip-View-Key": key}).status in (401, 403, 404)
    finally:
        guest.close()

    page.goto(BASE + "/trips/" + trip_id + "#itinerary")

    submit = pick("invalid-payer.xlsx")
    with page.expect_response(lambda r: r.url == endpoint + "/workbook-import") as denied:
        submit.click()
    assert denied.value.status == 422
    expect(dialog.get_by_role("alert")).to_contain_text(labels["row"])
    unchanged = api.get(endpoint).json()
    assert unchanged["revision"] == snapshot["revision"]
    assert unchanged["finance"] == snapshot["finance"] and unchanged["sectionData"] == snapshot["sectionData"]
    page.screenshot(path=EVIDENCE / f"{profile}-workbook-invalid-row.png", animations="disabled")
    dialog.get_by_role("button", name=labels["cancel"], exact=True).click()

    submit = pick("clear-food.xlsx", replace=True)
    mutation = api.post(endpoint + f"/days/{snapshot['days'][0]['id']}/activities", data={
        "title": "Saved after preview", "location": "", "notes": "", "time": "09:00",
    })
    assert mutation.ok, mutation.status
    fresh = api.get(endpoint).json()
    with page.expect_response(lambda r: r.url == endpoint + "/workbook-import") as stale:
        submit.click()
    assert stale.value.status == 409
    expect(dialog.get_by_role("button", name=labels["reload"], exact=True)).to_be_visible()
    assert api.get(endpoint).json() == fresh
    with page.expect_navigation(wait_until="load"):
        dialog.get_by_role("button", name=labels["reload"], exact=True).click()
    expect(dialog).to_have_count(0)
    submit = pick("clear-food.xlsx", replace=True)
    with page.expect_response(lambda r: r.url == endpoint + "/workbook-import") as cleared:
        submit.click()
    assert cleared.value.ok, cleared.value.status
    final = api.get(endpoint).json()
    assert "Demo cafe" not in str(final) and "Demo viewpoint" in str(final)
    assert final["days"] == fresh["days"] and final["members"] == fresh["members"]
    food_asset = endpoint + "/attachments/" + images["foodPlaces"]["id"]
    assert api.get(food_asset).status == 404
    assert not errors, errors
    api.dispose()
    context.close()
    print(f"PASS {profile}: eight-sheet preview and confirmed import, four saved days, three protected pictures after reload, revocation, and atomic stale/row-error handling", flush=True)


if __name__ == "__main__":
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ["TRIPPLAN_CHROMIUM_PATH"],
                                     args=["--no-sandbox", "--disable-dev-shm-usage"])
        for profile in PROFILES:
            verify(pw, browser, *profile)
        browser.close()
