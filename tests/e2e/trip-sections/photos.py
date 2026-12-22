"""Hotel, check-in, and menu photo workflows with real local Auth and PostgreSQL."""
from io import BytesIO
from os import environ, getenv
from pathlib import Path
from re import compile as pattern
from runpy import run_path

from PIL import Image
from playwright.sync_api import expect, sync_playwright

suite = run_path(str(Path(__file__).resolve().parent.parent / "itinerary-settings/browser.py"))
base = suite["BASE"]
evidence = Path(environ["TRIPPLAN_QA_EVIDENCE"])
expect.set_options(timeout=20000)

with BytesIO() as buffer:
    with Image.new("RGB", (24, 16), "teal") as photo:
        photo.save(buffer, "WEBP")
    webp = buffer.getvalue()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=environ["TRIPPLAN_CHROMIUM_PATH"],
                                 args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width, height in ((1280, 720), (390, 844)):
        if getenv("TRIPPLAN_PHOTO_VIEWPORT", str(width)) != str(width):
            continue
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 500,
                                  reduced_motion="reduce", locale="vi-VN")
        ctx.add_init_script("localStorage.setItem('tripplan-language','vi')")
        page = ctx.new_page()
        page.set_default_timeout(60000)
        api = suite["real_owner_api"](pw, page, {"sign_in": "Đăng nhập", "password": "Mật khẩu"})
        try:
            created = api.post(base + "/api/trips", data={
                "title": "Ảnh mẫu · 4 ngày", "startDate": "2026-07-18", "endDate": "2026-07-21",
            })
            assert created.ok
            path = "/trips/" + created.json()["id"]
            endpoint = base + "/api" + path
            blank_hotel = api.post(endpoint + "/section-entries", data={
                "kind": "lodging", "sectionId": None, "expectedRevision": created.json()["revision"],
                "values": {"name": "Nhà Thông", "location": "Đà Lạt", "phone": "0900000001"},
            })
            assert blank_hotel.ok
            page.goto(base + path, wait_until="domcontentloaded")
            for section, heading, label, name, sheet in (
                ("Khách sạn", "Thêm khách sạn", "Ảnh khách sạn", "Nhà Mây", "hotels"),
                ("Yêu thích", "Thêm địa điểm", "Ảnh địa điểm", "Vườn hoa", "checkIns"),
                ("Yêu thích", "Thêm quán ăn uống", "Ảnh thực đơn", "Bánh căn", "foodPlaces"),
            ):
                nav = page.get_by_role("link", name=section, exact=True)
                nav.click()
                expect(nav).to_have_attribute("aria-current", "page")
                if sheet == "hotels":
                    empty = page.get_by_text("Chưa có ảnh", exact=True).filter(visible=True)
                    expect(empty).to_have_count(1)
                    expect(empty).to_be_visible()
                    if width == 390:
                        phone = page.get_by_text("0900000001", exact=True).filter(visible=True)
                        assert empty.bounding_box()["y"] > phone.bounding_box()["y"]
                    page.screenshot(path=evidence / f"empty-row-hotels-{width}.png", animations="disabled")
                if sheet == "foodPlaces":
                    page.get_by_role("button", name=pattern("^Ăn uống")).click()
                page.get_by_role("button", name=pattern("^" + heading)).click()
                dialog = page.get_by_role("dialog")
                chooser = dialog.get_by_label(label, exact=True)
                page.screenshot(path=evidence / f"picker-{sheet}-{width}.png", animations="disabled")
                if sheet == "foodPlaces":
                    opening = dialog.locator("#section-value-opens").bounding_box()
                    closing = dialog.locator("#section-value-closes").bounding_box()
                    assert abs(opening["y"] - closing["y"]) <= 1 and opening["x"] < closing["x"], (opening, closing)
                    expect(dialog.get_by_role("checkbox", name="Đã ăn", exact=True)).not_to_be_checked()
                if sheet == "checkIns":
                    expect(dialog.get_by_role("heading", name="Thêm địa điểm check-in")).to_be_visible()
                expect(dialog.get_by_text("Chọn ảnh", exact=True)).to_be_visible()
                dialog.locator("#section-value-name").fill(name)
                if sheet == "hotels":
                    dialog.locator("#section-value-location").fill("Đà Lạt")
                if sheet == "foodPlaces":
                    dialog.get_by_role("checkbox", name="Đã ăn", exact=True).check()
                chooser.set_input_files({"name": "sample.webp", "mimeType": "image/webp", "buffer": webp})
                expect(dialog.get_by_text("sample.webp", exact=True)).to_be_visible()
                with page.expect_response(lambda response: response.url == endpoint + "/section-entries"
                                          and response.request.method == "POST", timeout=45000) as saved:
                    dialog.get_by_role("button", name="Thêm khách sạn" if sheet == "hotels" else "Thêm", exact=True).click()
                assert saved.value.status == 201
                entry = saved.value.json()["sectionData"]["entries"][-1]
                entry_id = entry["id"]
                if sheet == "foodPlaces":
                    assert entry["values"]["eaten"] == "yes"
                items = api.get(endpoint + "/attachments").json()
                assert any(item["entryId"] == entry_id and item["sheet"] == sheet
                           and item["mimeType"] == "image/png" for item in items)
                expect(dialog).to_have_count(0)
                page.get_by_role("button", name=f"1 ảnh: {name}", exact=True).filter(visible=True).click()
                image = dialog.get_by_role("img", name=f"{name} · 1")
                expect(image).to_have_js_property("naturalWidth", 24)
                page.screenshot(path=evidence / f"view-{sheet}-{width}.png", animations="disabled")
                page.keyboard.press("Escape")
                expect(dialog).to_have_count(0)
                if sheet == "hotels":
                    add_photo = page.get_by_role("button", name=f"Thêm ảnh: {name}", exact=True).filter(visible=True)
                    add_photo.click()
                    expect(dialog.get_by_role("button", name="Lưu", exact=True)).to_be_disabled()
                    dialog.get_by_label(label, exact=True).set_input_files(
                        {"name": "second.webp", "mimeType": "image/webp", "buffer": webp})
                    with page.expect_response(lambda response: response.url == endpoint + "/section-entries/" + entry_id
                                              and response.request.method == "PUT") as appended:
                        dialog.get_by_role("button", name="Lưu", exact=True).click()
                    assert appended.value.ok
                    updated = next(item for item in appended.value.json()["sectionData"]["entries"] if item["id"] == entry_id)
                    assert updated["values"] == entry["values"]
                    expect(page.get_by_role("button", name=f"2 ảnh: {name}", exact=True).filter(visible=True)).to_be_visible()
                    expect(add_photo).to_be_focused()
                    page.screenshot(path=evidence / f"row-hotels-{width}.png", animations="disabled")
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        finally:
            api.dispose()
            ctx.close()
        print(f"PASS hotel add and row append, check-in and menu photos with protected read {width}×{height}", flush=True)
