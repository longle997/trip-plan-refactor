"""Create-trip Playwright check with disposable loopback PostgreSQL and Auth.

Use the same QA environment variables and services as itinerary-settings/browser.py.
"""
import os
import re
import runpy
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

s = runpy.run_path(str(Path(__file__).resolve().parents[1] / "itinerary-settings/browser.py"))
base = s["BASE"]
evidence = Path(os.environ["TRIPPLAN_BROWSER_EVIDENCE"])
evidence.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=15000)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["TRIPPLAN_CHROMIUM_PATH"],
                                 args=["--no-sandbox", "--disable-dev-shm-usage"])
    for prefix, width, height in (("D", 1280, 720), ("M", 390, 844)):
        context = browser.new_context(viewport={"width": width, "height": height}, locale="vi-VN",
                                      reduced_motion="reduce", has_touch=width == 390)
        errors = []
        api = None
        try:
            context.add_init_script("localStorage.setItem('tripplan-language','vi')")
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.set_default_timeout(45000)
            api = s["real_owner_api"](pw, page, {"sign_in":"Đăng nhập", "password":"Mật khẩu"})
            if prefix == "M":
                fixture = api.post(base + "/api/trips", data={
                    "title":"Khám phá Đà Lạt bốn ngày","startDate":"2026-12-30","endDate":"2027-01-02",
                })
                assert fixture.ok
            page.goto(base, wait_until="domcontentloaded")
            if prefix == "M":
                expect(page.get_by_role("link", name="Khám phá Đà Lạt bốn ngày", exact=False)).to_be_visible()
            dialog = page.get_by_role("dialog")
            for title, start, end, mode, dates in (
                ("Chuyến đi chưa có ngày", None, None, "chronological", [None]),
                ("Chuyến đi bắt đầu hôm sau", "2027-02-26", None, "grouped", ["2027-02-26"]),
                ("Lịch trình bốn ngày", "2026-12-30", "2027-01-02", "chronological",
                 ["2026-12-30","2026-12-31","2027-01-01","2027-01-02"]),
            ):
                page.get_by_role("button", name="Tạo chuyến đi", exact=True).click()
                expect(dialog.get_by_role("heading", name="Tạo chuyến đi")).to_be_visible()
                grouped = dialog.get_by_role("radio", name="Sáng · Chiều · Tối", exact=False)
                clock = dialog.get_by_role("radio", name="Theo giờ", exact=False)
                expect(grouped).to_be_checked()
                expect(dialog.get_by_label("Ngày kết thúc", exact=True)).to_have_count(0)
                if start is None:
                    page.evaluate("document.fonts.ready.then(() => true)")
                    page.screenshot(path=evidence / f"{prefix}22.png", animations="disabled")
                if mode == "chronological":
                    if prefix == "D":
                        grouped.focus()
                        grouped.press("ArrowRight")
                    else:
                        dialog.get_by_text("Theo giờ", exact=True).click()
                    expect(clock).to_be_checked()
                dialog.get_by_label("Tên chuyến đi", exact=True).fill(title)
                if start:
                    dialog.get_by_label("Ngày bắt đầu", exact=True).fill(start)
                    expect(dialog.get_by_label("Ngày kết thúc", exact=True)).to_be_visible()
                if end:
                    dialog.get_by_label("Ngày kết thúc", exact=True).fill(end)
                assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
                with page.expect_response(lambda r: r.url == base + "/api/trips" and r.request.method == "POST") as saved:
                    dialog.get_by_role("button", name="Tạo chuyến đi", exact=True).click()
                assert saved.value.status == 201, saved.value.status
                expect(page).to_have_url(re.compile(re.escape(base) + r"/trips/[0-9a-f-]{36}$"))
                persisted = api.get(base + "/api" + page.url.removeprefix(base))
                assert persisted.ok, persisted.status
                trip = persisted.json()
                assert trip["itineraryMode"] == mode
                assert [day["date"] for day in trip["days"]] == dates
                assert len(set(day["id"] for day in trip["days"])) == len(dates)
                assert trip["startDate"] == start and trip["endDate"] == (end or start)
                expect(page.get_by_role("heading", name=title, exact=True)).to_be_visible()
                page.reload(wait_until="domcontentloaded")
                expect(page.get_by_role("heading", name=title, exact=True)).to_be_visible()
                expect(page.get_by_role("button", name="Theo giờ" if mode == "chronological" else "Theo buổi", exact=True)).to_have_attribute("aria-pressed", "true")
                assert api.get(base + "/api/trips/" + trip["id"]).json() == trip
                page.goto(base, wait_until="domcontentloaded")
                expect(page.get_by_role("link", name=title, exact=False)).to_be_visible()
            assert not errors, errors
            print(f"PASS {width}x{height}: undated, one day, four-day range; keyboard/touch, mode, reload, no overflow")
        finally:
            if api is not None:
                api.dispose()
            context.close()
    browser.close()
