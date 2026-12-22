"""Issue #7 HTTP + Chromium integration against synthetic local GoTrue/PostgreSQL."""
import os
import re
import runpy
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

shared = runpy.run_path(str(Path(__file__).resolve().parents[1] / "itinerary-settings" / "browser.py"))
BASE, evidence, sign_in = shared["BASE"], shared["EVIDENCE"], shared["real_owner_api"]

COPY = {
    "en": dict(signin="Sign in", password="Password", lodging="Lodging", transport="Transport", favors="Favorites",
               add="Add lodging", name="Hotel name", location="Location", phone="Phone", save="Save", edit="Edit entry",
               remove="Delete entry", rental="Rentals", food="Food", search="Search", manage="Manage sections",
               custom="Add section", custom_title="Blank section name", custom_save="Add blank section", add_row="Add row", item="Item", cancel="Cancel",
               locale="Language", signout="Sign out", share="Share trip"),
    "vi": dict(signin="Đăng nhập", password="Mật khẩu", lodging="Khách sạn", transport="Di chuyển", favors="Yêu thích",
               add="Thêm khách sạn", name="Tên khách sạn", location="Địa điểm", phone="Số điện thoại", save="Lưu", edit="Sửa mục",
               remove="Xóa mục", rental="Xe thuê", food="Ăn uống", search="Tìm kiếm", manage="Quản lý mục",
               custom="Thêm mục", custom_title="Tên mục trống", custom_save="Thêm mục trống", add_row="Thêm dòng", item="Mục", cancel="Hủy",
               locale="Ngôn ngữ", signout="Đăng xuất", share="Chia sẻ chuyến đi"),
}


def run(playwright, browser, width, height, locale, lang):
    label = COPY[lang]
    mobile = width < 500
    profile = "mobile-vi" if mobile else "desktop-en"
    context = browser.new_context(viewport={"width": width, "height": height}, locale=locale, has_touch=mobile)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    api = sign_in(playwright, page, {"sign_in": label["signin"], "password": label["password"]})
    response = api.post(BASE + "/api/trips", data={
        "title": "QA · Đà Lạt 4 ngày", "startDate": "2027-02-12", "endDate": "2027-02-15",
    })
    assert response.ok, f"Trip creation failed: {response.status} {response.text()}"
    trip = response.json()
    url = f"{BASE}/trips/{trip['id']}"
    endpoint = f"{BASE}/api/trips/{trip['id']}"
    for day, location in zip(trip["days"], ("Xuân Hương", "Cầu Đất", "Datanla", "Tuyền Lâm"), strict=True):
        assert api.post(endpoint + f"/days/{day['id']}/activities", data={
            "title": location, "time": "09:00", "location": "Đà Lạt", "notes": "Synthetic trip",
        }).ok

    def insert(kind, values, section_id=None):
        rev = api.get(endpoint).json()["revision"]
        result = api.post(endpoint + "/section-entries", data={
            "kind": kind, "sectionId": section_id, "values": values, "expectedRevision": rev,
        })
        assert result.ok, f"{kind}: {result.status} {result.text()}"

    insert("lodging", {"name": "Pine Lodge", "location": "Đà Lạt", "phone": "0700000000"})
    insert("ride", {"name": "Airport Shuttle", "mode": "car", "start": "08:30", "pickup": "Liên Khương"})
    insert("rental", {"name": "Lake Bike Rental", "pickupDate": "2027-02-13", "returnDate": "2027-02-14"})
    insert("check-in", {"name": "Vườn hoa", "location": "Đà Lạt", "fee": "80000"})
    insert("food", {"name": "Chợ Đêm", "location": "Xuân Hương", "opens": "18:00", "closes": "22:00", "eaten": "no"})
    lodging_column = str(uuid4())
    revision = api.get(endpoint).json()["revision"]
    result = api.put(endpoint + "/section-columns/lodging", data={
        "columns": [{"id": lodging_column, "label": "Room type", "kind": "text", "options": []}],
        "confirmRemovedIds": [], "expectedRevision": revision,
    })
    assert result.ok, result.text()
    page.goto(url + "#lodging")
    text = lambda name: page.get_by_text(name, exact=True).filter(visible=True)
    button = lambda key: page.get_by_role("button", name=label[key], exact=True)
    expect(text("Pine Lodge")).to_be_visible()
    language_box = page.get_by_role("combobox", name=label["locale"], exact=True).bounding_box()
    assert language_box
    for control in ("signout", "share"):
        action = button(control).bounding_box()
        assert action
        assert (language_box["x"] + language_box["width"] <= action["x"]
                or language_box["x"] >= action["x"] + action["width"]
                or language_box["y"] + language_box["height"] <= action["y"]
                or language_box["y"] >= action["y"] + action["height"]), (profile, control)
        if mobile:
            assert button(control).evaluate("""node => {
              const b = node.getBoundingClientRect()
              const point = document.elementFromPoint(b.x + b.width / 2, b.y - 3)
              return point === node || node.contains(point)
            }"""), (profile, control, "expanded mobile hit area")
    dialog = page.get_by_role("dialog")
    button("add").click()
    dialog.get_by_role("textbox", name=label["name"], exact=True).fill("Synthetic Hotel")
    dialog.get_by_role("textbox", name=label["location"], exact=True).fill("Xuân Hương")
    dialog.get_by_role("textbox", name=label["phone"], exact=True).fill("0700000001")
    dialog.get_by_role("textbox", name="Room type", exact=True).fill("Twin room")
    dialog.get_by_role("button", name=label["add"], exact=True).click()
    expect(text("Synthetic Hotel")).to_be_visible()
    page.screenshot(path=evidence / f"{profile}-lodging.png", animations="disabled")
    def entry_action(entry_name, key, *, card=False):
        if mobile and card:
            page.locator(f'summary[aria-label$=": {entry_name}"]').filter(visible=True).tap()
            button(key).tap()
        else:
            row = page.get_by_role("row").filter(has_text=entry_name)
            action = row.get_by_role("button", name=re.compile("^" + re.escape(label[key]) + r"(?:$|:)"))
            if mobile:
                action.tap()
            else:
                action.click()

    entry_action("Synthetic Hotel", "edit", card=True)
    dialog.get_by_role("textbox", name=label["name"], exact=True).fill("Edited Hotel")
    dialog.get_by_role("button", name=label["save"], exact=True).click()
    expect(text("Edited Hotel")).to_be_visible()
    page.reload()
    expect(text("Edited Hotel")).to_be_visible()
    expect(text("Twin room")).to_be_visible()
    entry_action("Edited Hotel", "remove", card=True)
    dialog.get_by_role("button", name=label["remove"], exact=True).click()
    expect(text("Edited Hotel")).to_have_count(0)

    page.goto(url + "#transport")
    expect(text("Airport Shuttle")).to_be_visible()
    button("rental").click()
    expect(text("Lake Bike Rental")).to_be_visible()
    expect(page.get_by_role("heading", name=label["rental"], exact=True)).to_be_visible()
    page.screenshot(path=evidence / f"{profile}-rental.png", animations="disabled")

    page.goto(url + "#favorites")
    expect(text("Vườn hoa")).to_be_visible()
    expect(page.get_by_role("table")).to_have_count(0)
    page.get_by_role("searchbox", name=label["search"]).fill("vuon hoa")
    expect(text("Vườn hoa")).to_be_visible()
    button("food").click()
    expect(text("Chợ Đêm")).to_be_visible()
    expect(page.get_by_role("table")).to_have_count(0)
    page.screenshot(path=evidence / f"{profile}-food.png", animations="disabled")

    button("manage").click()
    dialog.get_by_role("button", name=label["custom"], exact=True).click()
    dialog.get_by_role("textbox", name=label["custom_title"], exact=True).fill("Trip checklist")
    dialog.get_by_role("button", name=label["custom_save"], exact=True).click()
    expect(page.get_by_role("heading", name="Trip checklist")).to_be_visible()
    section = api.get(endpoint).json()["sectionData"]["customSections"][0]
    columns = [{"id": str(uuid4()), "label": label_text, "kind": "text", "options": []}
               for label_text in ("Extra details", "Packing owner", "Backup plan", "Notes for travelers")]
    snapshot = api.get(endpoint).json()
    update = api.put(endpoint + "/custom-sections/" + section["id"], data={
        "title": "Trip checklist", "columns": columns,
        "confirmRemovedIds": [], "expectedRevision": snapshot["revision"],
    })
    assert update.ok
    page.reload()
    button("add_row").click()
    dialog.get_by_role("textbox", name=label["item"], exact=True).fill("Pack a raincoat")
    dialog.get_by_role("textbox", name="Extra details", exact=True).fill("Checked")
    dialog.get_by_role("button", name=label["save"], exact=True).click()
    expect(text("Pack a raincoat")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.screenshot(path=evidence / f"{profile}-custom.png", animations="disabled")
    if mobile:
        grid = page.get_by_role("table").locator("..")
        assert grid.evaluate("(node) => node.scrollWidth > node.clientWidth")
    entry_action("Pack a raincoat", "edit")
    expect(dialog.get_by_role("textbox", name="Extra details", exact=True)).to_have_value("Checked")
    dialog.get_by_role("button", name=label["cancel"], exact=True).click()


    key = api.post(endpoint + "/share-link").json()["key"]
    viewer = browser.new_context(viewport={"width": width, "height": height}, locale=locale)
    guest = viewer.new_page()
    guest.goto(url + "#key=" + key + "&section=lodging")
    expect(guest.get_by_text("Pine Lodge", exact=True).filter(visible=True)).to_be_visible()
    expect(guest.get_by_text("0700000000", exact=True)).to_have_count(0)
    expect(guest.get_by_role("button", name=label["add"], exact=True)).to_have_count(0)
    guest.reload()
    expect(guest.get_by_text("Pine Lodge", exact=True).filter(visible=True)).to_be_visible()
    for fragment, guest_text in (("transport", "Airport Shuttle"), ("favorites", "Vườn hoa"), (section["id"], "Pack a raincoat")):
        guest.goto(url + "#key=" + key + "&section=" + fragment)
        expect(guest.get_by_text(guest_text, exact=True).filter(visible=True)).to_be_visible()
    viewer.close()
    api.dispose()
    context.close()
    assert not errors, errors
    print(f"PASS {profile}: four-day fixture, sections, persistence, search, custom fields, and viewer redaction")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ["TRIPPLAN_CHROMIUM_PATH"], args=["--no-sandbox", "--disable-dev-shm-usage"])
        for args in ((1280, 720, "en-US", "en"), (390, 844, "vi-VN", "vi")):
            run(playwright, browser, *args)
        browser.close()
