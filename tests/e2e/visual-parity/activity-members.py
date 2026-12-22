"""Rendered itinerary, activity forms, and member controls on a four-day trip."""
import os
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "polls"))
from browser import BASE, LABELS, evidence, sign_in


def run(pw, browser, width, height, lang):
    mobile = width < 500
    vi = lang == "vi"
    profile = f"{width}-{lang}"
    context = browser.new_context(viewport={"width": width, "height": height},
                                  locale="vi-VN" if vi else "en-US", has_touch=mobile)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    _, api = sign_in(pw, page, LABELS[lang])
    created = api.post(BASE + "/api/trips", data={
        "title": "Khám phá Đà Lạt bốn ngày", "startDate": "2026-12-30", "endDate": "2027-01-02",
    })
    assert created.ok
    trip = created.json()
    endpoint = BASE + "/api/trips/" + trip["id"]
    for day, title, location in zip(trip["days"],
            ("Dạo quanh hồ Xuân Hương", "Datanla", "Vườn hoa", "Tuyền Lâm"),
            ("Hồ Xuân Hương", "Prenn", "Đà Lạt", "Hồ Tuyền Lâm"), strict=True):
        assert api.post(endpoint + f"/days/{day['id']}/activities", data={
            "title": title, "location": location, "time": "08:00", "notes": "Mang theo nước và áo khoác nhẹ.",
            "dayPart": "morning",
        }).ok
    for i, name in enumerate(("Lena Park", "Mina Sato", "Jules Martin", "Sam Rivera"), 1):
        assert api.post(endpoint + "/members", data={
            "name": name, "phone": f"+1 202-555-010{i}", "expectedRevision": api.get(endpoint).json()["revision"],
        }).ok
    url = BASE + "/trips/" + trip["id"]
    page.goto(url)
    add = page.get_by_role("button", name="Thêm hoạt động" if vi else "Add activity", exact=True)
    expect(add).to_be_visible()
    page.screenshot(path=evidence / f"{profile}-itinerary.png", animations="disabled")
    add.click()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    page.screenshot(path=evidence / f"{profile}-activity-add.png", animations="disabled")
    box = dialog.bounding_box()
    close = dialog.get_by_role("button", name="Đóng" if vi else "Close", exact=True)
    assert box is not None
    assert (abs(box["y"] + box["height"] - height) <= 1 if mobile else box["y"] >= 12), box
    assert not mobile or (abs(box["x"]) <= 1 and abs(box["width"] - width) <= 1), box
    assert not mobile or close.bounding_box()["height"] >= 44
    before = api.get(endpoint).json()
    close.click()
    expect(add).to_be_focused()
    assert api.get(endpoint).json() == before

    edit = page.get_by_role("button", name="Sửa hoạt động" if vi else "Edit activity", exact=True)
    toggle = page.get_by_role("button", name=("Thao tác" if vi else "Actions") + ": Dạo quanh hồ Xuân Hương", exact=True)
    if mobile:
        toggle.click()
    edit.click()
    expect(dialog.locator("#activity-title")).to_have_value("Dạo quanh hồ Xuân Hương")
    page.screenshot(path=evidence / f"{profile}-activity-edit.png", animations="disabled")
    page.keyboard.press("Escape")
    expect(toggle if mobile else edit).to_be_focused()
    assert api.get(endpoint).json() == before

    page.goto(url + "#members")
    member_add = page.get_by_role("button", name="Thêm thành viên" if vi else "Add member", exact=True)
    expect(member_add).to_be_visible()
    page.evaluate("window.scrollTo(0, 0)")
    page.screenshot(path=evidence / f"{profile}-members.png", animations="disabled")
    assert not mobile or member_add.evaluate("e => getComputedStyle(e.parentElement).position === 'fixed'")
    member_add.click()
    expect(dialog.locator("#roster-name")).to_be_visible()
    page.keyboard.press("Escape")
    expect(member_add).to_be_focused()
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    assert not errors, errors
    api.dispose()
    context.close()
    print(f"PASS {profile}: activity add/edit, cancel without writes, member Add and focus, no horizontal overflow", flush=True)


if __name__ == "__main__":
    evidence.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ["TRIPPLAN_CHROMIUM_PATH"],
                                     args=["--no-sandbox", "--disable-dev-shm-usage"])
        for profile in ((390, 844, "vi"), (1280, 720, "vi"), (390, 844, "en")):
            run(pw, browser, *profile)
        browser.close()
