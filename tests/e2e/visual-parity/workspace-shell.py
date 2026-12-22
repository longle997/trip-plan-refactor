"""Trip workspace header and responsive navigation acceptance on loopback services."""
import os
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "polls"))
from browser import BASE, LABELS, evidence, sign_in


def check(pw, browser, width, height, lang):
    mobile, vi = width < 1024, lang == "vi"
    context = browser.new_context(viewport={"width": width, "height": height}, has_touch=mobile,
                                  locale="vi-VN" if vi else "en-US")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    _, api = sign_in(pw, page, LABELS[lang])
    response = api.post(BASE + "/api/trips", data={
        "title": "Tokyo & Kyoto · 4 ngày", "startDate": "2026-07-18", "endDate": "2026-07-21",
    })
    assert response.ok
    trip = response.json()
    assert len(trip["days"]) == 4
    endpoint = BASE + "/api/trips/" + trip["id"]
    for day, title in zip(trip["days"], ("Đến nơi và nhận phòng", "Gion", "Kamo", "Haneda"), strict=True):
        assert api.post(endpoint + f"/days/{day['id']}/activities", data={
            "title": title, "location": "Shibuya", "time": "10:30",
        }).ok
    for index, name in enumerate(("Lena Park", "Mina Sato", "Jules Martin", "Sam Rivera"), 1):
        assert api.post(endpoint + "/members", data={
            "name": name, "phone": f"+1 202-555-010{index}", "expectedRevision": api.get(endpoint).json()["revision"],
        }).ok
    url = BASE + "/trips/" + trip["id"]
    page.goto(url)
    share_name = "Chia sẻ chuyến đi" if vi else "Share trip"
    member_name = "Thành viên" if vi else "Members"
    language_name = "Ngôn ngữ" if vi else "Language"
    sign_out_name = "Đăng xuất" if vi else "Sign out"
    share = page.get_by_role("button", name=share_name, exact=True)
    language = page.get_by_role("combobox", name=language_name, exact=True)
    sign_out = page.get_by_role("button", name=sign_out_name, exact=True)
    expect(share).to_be_visible()
    expect(language).to_be_visible()
    expect(sign_out).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    nav = page.get_by_role("navigation", name="Điều hướng chuyến đi" if vi else "Trip navigation", exact=True)
    links = nav.get_by_role("link")
    if mobile:
        positions = [links.nth(i).bounding_box() for i in range(5)]
        assert all(abs(b["width"] - width / 5) <= 1 for b in positions), positions
        assert abs(positions[-1]["x"] + positions[-1]["width"] - width) <= 1, positions
        assert all(b["height"] >= 44 for b in positions)
    else:
        picker_rect, sign_out_rect, share_rect = [item.bounding_box() for item in (language, sign_out, share)]
        assert picker_rect["x"] + picker_rect["width"] <= sign_out_rect["x"] + 1
        assert sign_out_rect["x"] + sign_out_rect["width"] <= share_rect["x"] + 1
    page.screenshot(path=evidence / f"shell-{width}-{lang}-itinerary.png", animations="disabled")
    share.click()
    dialog = page.get_by_role("dialog")
    expect(dialog.get_by_role("heading", name="Liên kết chỉ xem" if vi else "Read-only link", exact=True)).to_be_visible()
    page.keyboard.press("Escape")
    expect(share).to_be_focused()
    nav.get_by_role("link", name=member_name, exact=True).click()
    expect(nav.get_by_role("link", name=member_name, exact=True)).to_have_attribute("aria-current", "page")
    expect(page.get_by_text("Lena Park", exact=True).filter(visible=True)).to_be_visible()
    heading = page.get_by_role("heading", name="Thành viên chuyến đi" if vi else "Trip members", exact=True)
    expect(heading).to_be_focused()
    assert page.evaluate("window.scrollY === 0")
    if not mobile:
        header = page.get_by_role("table").get_by_role("columnheader")
        assert header.count() == 4
        expect(header.first).to_have_text("#")
    page.screenshot(path=evidence / f"shell-{width}-{lang}-members.png", animations="disabled")
    language.select_option("en" if vi else "vi")
    expect(page.get_by_role("button", name="Share trip" if vi else "Chia sẻ chuyến đi", exact=True)).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    assert not errors, errors
    api.dispose()
    context.close()
    print(f"PASS {width}x{height}/{lang}: distinct header controls, accessible Share, member navigation and language switch", flush=True)


if __name__ == "__main__":
    evidence.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ["TRIPPLAN_CHROMIUM_PATH"],
                                     args=["--no-sandbox", "--disable-dev-shm-usage"])
        for profile in ((390, 844, "vi"), (1280, 720, "vi"), (320, 740, "en")):
            check(pw, browser, *profile)
        browser.close()
