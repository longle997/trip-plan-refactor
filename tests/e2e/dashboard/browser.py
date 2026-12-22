"""Real disposable Auth/PostgreSQL dashboard and link entry on desktop and mobile."""
from os import environ
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

base = run_path(str(Path(__file__).resolve().parent.parent / "itinerary-settings/browser.py"))
origin = base["BASE"]
expect.set_options(timeout=60000)
profiles = [(1280, 720, "vi"), (390, 844, "vi"), (320, 640, "en")]
output = Path(environ["TRIPPLAN_QA_EVIDENCE"])

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=environ.get("TRIPPLAN_CHROMIUM_PATH"), args=["--no-sandbox"])
    for width, height, lang in profiles:
        if environ.get("TRIPPLAN_QA_WIDTH") not in (None, str(width)):
            continue
        vi = lang == "vi"
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 500, reduced_motion="reduce")
        ctx.add_init_script(f"localStorage.setItem('tripplan-language', '{lang}')")
        page = ctx.new_page()
        page.set_default_timeout(45000)
        page.goto(origin, wait_until="domcontentloaded")
        expect(page.get_by_role("button", name="Đăng nhập" if vi else "Sign in", exact=True)).to_be_visible()
        page.screenshot(path=output / f"landing-{width}.png", animations="disabled")
        expect(page.get_by_role("textbox", name="Liên kết chia sẻ" if vi else "Shared trip link")).to_be_visible()
        api = base["real_owner_api"](pw, page, {
            "sign_in": "Đăng nhập" if vi else "Sign in",
            "password": "Mật khẩu" if vi else "Password",
        })
        try:
            title = "Tokyo & Kyoto · 4 ngày" if vi else "Tokyo & Kyoto · 4 days"
            result = api.post(origin + "/api/trips", data={
                "title": title, "startDate": "2026-07-18", "endDate": "2026-07-21",
            })
            assert result.ok
            trip_id = result.json()["id"]
            key_response = api.post(f"{origin}/api/trips/{trip_id}/share-link")
            assert key_response.ok
            link = f"{origin}/trips/{trip_id}?key={key_response.json()['key']}"
            page.goto(origin, wait_until="domcontentloaded")
            trip = page.get_by_role("link", name=title, exact=False)
            expect(trip).to_be_visible()
            expect(trip).to_contain_text("Chủ chuyến đi" if vi else "Trip owner")
            expect(page.get_by_role("heading", level=1)).to_contain_text("sẵn sàng" if vi else "ready")
            create = page.get_by_role("button", name="Tạo chuyến đi" if vi else "Create trip", exact=True)
            create.click()
            dialog = page.get_by_role("dialog")
            expect(dialog).to_be_visible()
            dialog.evaluate("node => Promise.all(node.getAnimations().map(animation => animation.finished))")
            box = dialog.bounding_box()
            assert box is not None
            bottom = box["y"] + box["height"]
            assert abs((bottom if width < 640 else box["y"] + box["height"] / 2) - (height if width < 640 else height / 2)) <= 2, box
            expect(dialog.get_by_role("button", name="Đóng" if vi else "Close", exact=True)).to_be_visible()
            page.screenshot(path=output / f"create-{width}.png", animations="disabled")
            page.keyboard.press("Escape")
            expect(dialog).to_have_count(0)
            expect(create).to_be_focused()
            field = page.get_by_role("textbox", name="Liên kết chia sẻ" if vi else "Shared trip link")
            expect(field).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            page.screenshot(path=output / f"dashboard-{width}.png", animations="disabled")
            page.get_by_role("link", name="Mở chuyến đi" if vi else "Open a trip", exact=True).click()
            expect(field).to_be_focused()
            field.fill("https://example.test/trips/" + trip_id + "?key=sample")
            field.press("Enter")
            expect(page.get_by_role("alert")).to_be_visible()
            assert urlsplit(page.url).path == "/"
            field.fill(link)
            field.press("Enter")
            expect(page.get_by_role("heading", name=title, exact=True)).to_be_visible()
            assert urlsplit(page.url).path == f"/trips/{trip_id}"
            sanitized_path = urlsplit(page.url).path
            viewer = browser.new_context()
            try:
                guest = viewer.new_page()
                guest.goto(origin, wait_until="domcontentloaded")
                guest_field = guest.get_by_role("textbox", name="Shared trip link")
                guest_field.fill(link)
                with guest.expect_response(lambda response: urlsplit(response.url).path == "/api" + sanitized_path, timeout=60000) as trip_read:
                    guest_field.press("Enter")
                assert trip_read.value.status == 200
                expect(guest.get_by_role("heading", name=title, exact=True)).to_be_visible()
                expect(guest.get_by_role("button", name="Add activity", exact=True)).to_have_count(0)
            finally:
                viewer.close()
            with page.expect_response(lambda response: urlsplit(response.url).path == "/api/session", timeout=60000) as session_check:
                page.goto(origin, wait_until="domcontentloaded")
            if session_check.value.status == 503:
                # Recover a disposable identity-service timeout through the real UI.
                print("Retrying transient local Auth failure", flush=True)
                page.get_by_role("button", name="Thử lại" if vi else "Try again", exact=True).click()
            trip.click()
            expect(page.get_by_role("heading", name=title, exact=True)).to_be_visible()
            assert urlsplit(page.url).path == sanitized_path and not urlsplit(page.url).query
        finally:
            api.dispose()
            ctx.close()
        print(f"PASS dashboard {width}×{height} {lang}", flush=True)
