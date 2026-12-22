"""Browser acceptance with four-day synthetic trips and disposable local Auth/PostgreSQL."""
import os
import runpy
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

shared = runpy.run_path(str(Path(__file__).resolve().parents[1] / "itinerary-settings" / "browser.py"))
BASE, evidence, sign_in = shared["BASE"], shared["EVIDENCE"], shared["real_owner_api"]

profiles = (
    ("desktop-en", 1280, 720, "en-US", ("Sign in", "Password", "Members", "Itinerary", "Manage sections", "Add member", "Member name",
                                       "Phone (optional)", "Save settings", "Edit member", "Remove member", "Move up", "Visible")),
    ("mobile-vi", 390, 844, "vi-VN", ("Đăng nhập", "Mật khẩu", "Thành viên", "Lịch trình", "Quản lý mục", "Thêm thành viên", "Tên thành viên",
                                      "Điện thoại (không bắt buộc)", "Lưu cài đặt", "Sửa thành viên", "Xóa thành viên", "Di chuyển lên", "Hiển thị")),
)


def check(playwright, browser, profile, width, height, locale, labels):
    signin, password, members, itinerary, manage, add, name, phone, save, edit, remove, up, visible = labels
    context = browser.new_context(viewport={"width": width, "height": height}, locale=locale, has_touch=width < 500)
    context.add_init_script(f"localStorage.setItem('tripplan-language','{locale[:2]}')")
    page = context.new_page()
    page.set_default_timeout(45000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    api = sign_in(playwright, page, {"sign_in": signin, "password": password})
    trip = api.post(BASE + "/api/trips", data={
        "title": "QA · Bốn ngày ở Đà Lạt", "startDate": "2027-02-12", "endDate": "2027-02-15",
    }).json()
    url = BASE + "/trips/" + trip["id"]
    endpoint = BASE + "/api/trips/" + trip["id"]
    for day, activity in zip(trip["days"], ("Cầu Đất", "Datanla", "Xuân Hương", "Tuyền Lâm"), strict=True):
        assert api.post(endpoint + f"/days/{day['id']}/activities", data={
            "title": activity, "time": "09:30", "location": "Đà Lạt", "notes": "Synthetic test",
        }).ok
    page.goto(url)
    link = page.get_by_role("link", name=members, exact=True)
    if width < 500:
        link.tap()
    else:
        link.focus()
        link.press("Enter")
    expect(link).to_have_attribute("aria-current", "page")
    roster_heading = "Thành viên chuyến đi" if locale == "vi-VN" else "Trip members"
    expect(page.get_by_role("heading", name=roster_heading, exact=True)).to_be_focused()
    page.get_by_role("button", name=add, exact=True).click()
    dialog = page.get_by_role("dialog")
    vi = locale == "vi-VN"
    guest_mode = "Khách" if vi else "Guest"
    editor_mode = "Người chỉnh sửa" if vi else "Editor"
    expect(dialog.get_by_role("button", name=guest_mode, exact=True)).to_have_attribute("aria-pressed", "true")
    page.screenshot(path=evidence / f"{profile}-add-guest.png", animations="disabled")
    dialog.locator("#roster-name").fill("An Nguyễn")
    dialog.locator("#roster-phone").fill("0700000000")
    dialog.get_by_role("button", name=add, exact=True).click()
    expect(page.get_by_text("An Nguyễn", exact=True).filter(visible=True)).to_be_visible()
    if width < 500:
        page.locator("summary").filter(has_text="Thao tác thành viên: An Nguyễn").click()
    page.get_by_role("button", name=edit + ": An Nguyễn", exact=True).click()
    dialog.get_by_label(name, exact=True).fill("An Phạm")
    dialog.get_by_role("button", name=save, exact=True).click()
    expect(page.get_by_text("An Phạm", exact=True).filter(visible=True)).to_be_visible()
    page.reload()
    expect(page.get_by_text("An Phạm", exact=True).filter(visible=True)).to_be_visible()

    snapshot = api.get(endpoint).json()
    assert api.post(endpoint + "/members", data={
        "name": "Bình", "expectedRevision": snapshot["revision"],
    }).ok
    page.reload()
    expect(page.get_by_text("Bình", exact=True).filter(visible=True)).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.screenshot(path=evidence / f"{profile}-members.png", animations="disabled")
    if width < 500:
        page.locator("summary").filter(has_text="Thao tác thành viên: Bình").click()
    page.get_by_role("button", name=remove + ": Bình", exact=True).click()
    dialog.get_by_role("button", name=remove, exact=True).click()
    expect(page.get_by_text("Bình", exact=True)).to_have_count(0)

    page.get_by_role("link", name=itinerary, exact=True).click()
    expect(page.get_by_text("Cầu Đất", exact=True)).to_be_visible()
    page.go_back()
    expect(link).to_have_attribute("aria-current", "page")
    expect(link).to_have_attribute("aria-current", "page")
    editor_context = browser.new_context(viewport={"width": width, "height": height}, locale=locale)
    editor_context.add_init_script(f"localStorage.setItem('tripplan-language','{locale[:2]}')")
    editor_page = editor_context.new_page()
    editor_api = sign_in(playwright, editor_page, {"sign_in": signin, "password": password})
    provider = os.environ["TRIPPLAN_SUPABASE_AUTH_URL"]
    account = editor_api.get(provider + "/user")
    assert account.ok, account.status
    address = account.json()["email"]
    page.get_by_role("button", name=add, exact=True).click()
    dialog.get_by_role("button", name=editor_mode, exact=True).click()
    expect(dialog.get_by_role("button", name=editor_mode, exact=True)).to_have_attribute("aria-pressed", "true")
    selector = dialog.locator("#member-roster-link")
    expect(selector).to_have_value("")
    page.screenshot(path=evidence / f"{profile}-add-editor.png", animations="disabled")
    member_id = api.get(endpoint).json()["members"][0]["id"]
    selector.select_option(member_id)
    dialog.locator("#member-editor-email").fill(address)
    dialog.get_by_role("button", name="Thêm người chỉnh sửa" if vi else "Add editor", exact=True).click()
    expect(dialog).to_have_count(0)
    expect(page.get_by_role("button", name=add, exact=True)).to_be_focused()
    assert api.get(endpoint + "/editors").json() == [
        {"email": address, "status": "pending", "rosterMemberId": member_id}
    ]
    editor_page.goto(url + "#members")
    expect(editor_page.get_by_text("An Phạm", exact=True).filter(visible=True)).to_be_visible()
    expect(editor_page.get_by_role("button", name=add, exact=True)).to_be_visible()
    editor_page.get_by_role("button", name=add, exact=True).click()
    expect(editor_page.get_by_role("dialog").get_by_role("button", name=editor_mode, exact=True)).to_have_count(0)
    assert api.get(endpoint + "/editors").json()[0]["status"] == "active"
    assert len(api.get(endpoint).json()["members"]) == 1
    assert api.delete(endpoint + "/editors", data={"email": address}).ok
    assert editor_api.get(endpoint).status == 404
    assert api.get(endpoint).json()["members"][0]["id"] == member_id
    editor_api.dispose()
    editor_context.close()
    page.go_forward()
    expect(page.get_by_text("Cầu Đất", exact=True)).to_be_visible()
    page.get_by_role("button", name=manage, exact=True).click()
    dialog.get_by_role("button", name=up + ": " + members, exact=True).click()
    dialog.get_by_role("checkbox", name=visible + ": " + itinerary).uncheck()
    page.screenshot(path=evidence / f"{profile}-sections.png", animations="disabled")
    dialog.get_by_role("button", name=save, exact=True).click()
    expect(link).to_have_attribute("aria-current", "page")
    page.reload()
    expect(link).to_have_attribute("aria-current", "page")
    settled = api.get(endpoint).json()
    assert [section for section in settled["sections"] if section["id"] in {"members", "itinerary"}] == [
        {"id": "members", "visible": True}, {"id": "itinerary", "visible": False},
    ]
    assert [day["activities"][0]["title"] for day in settled["days"]] == ["Cầu Đất", "Datanla", "Xuân Hương", "Tuyền Lâm"]
    key = api.post(endpoint + "/share-link").json()["key"]
    viewer = browser.new_context(viewport={"width": width, "height": height}, locale=locale)
    guest = viewer.new_page()
    guest.goto(url + "#key=" + key + "&section=members")
    expect(guest.get_by_text("An Phạm", exact=True).filter(visible=True)).to_be_visible()
    expect(guest.get_by_text("0700000000", exact=True)).to_have_count(0)
    expect(guest.get_by_role("button", name=add, exact=True)).to_have_count(0)
    expect(guest.get_by_role("button", name=manage, exact=True)).to_have_count(0)
    viewer.close()
    api.dispose()
    context.close()
    assert not errors, errors
    print(f"PASS: {profile}: guest/editor dialog, linked account activation and revocation, navigation, viewer and four saved days")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ["TRIPPLAN_CHROMIUM_PATH"], args=["--no-sandbox"])
    for profile in profiles:
        check(playwright, browser, *profile)
    browser.close()
