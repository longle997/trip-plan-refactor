"""Check responsive expense and contribution form geometry and field order."""
import os
from pathlib import Path
from runpy import run_path

from playwright.sync_api import expect, sync_playwright

suite = run_path(str(Path(__file__).with_name("browser.py")))
base = suite["BASE"]
evidence = suite["evidence"]
expect.set_options(timeout=20000)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["TRIPPLAN_CHROMIUM_PATH"],
                                 args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width, height in ((1280, 720), (390, 844)):
        if os.getenv("TRIPPLAN_FINANCE_VIEWPORT", str(width)) != str(width):
            continue
        mobile = width < 500
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=mobile,
                                  reduced_motion="reduce", locale="vi-VN")
        ctx.add_init_script("localStorage.setItem('tripplan-language','vi')")
        page = ctx.new_page()
        page.set_default_timeout(45000)
        api = suite["sign_in"](pw, page, {"sign_in": "Đăng nhập", "password": "Mật khẩu"})
        try:
            trip = api.post(base + "/api/trips", data={
                "title": "Finance layout · 4 ngày", "startDate": "2026-07-18", "endDate": "2026-07-21",
            })
            assert trip.ok
            item = trip.json()
            path = "/trips/" + item["id"]
            assert api.post(base + "/api" + path + "/members", data={
                "name": "Thành viên mẫu", "expectedRevision": item["revision"],
            }).ok
            page.goto(base + path, wait_until="domcontentloaded")
            labels = suite["LABELS"]["vi"]
            expense_nav = page.get_by_role("link", name=labels["expenses"], exact=True)
            expense_nav.click()
            expect(expense_nav).to_have_attribute("aria-current", "page")
            expect(page.locator("#finance-heading")).to_be_visible()
            dialog = page.get_by_role("dialog")
            button = lambda label: page.get_by_role("button", name=label, exact=True)
            for kind, fields in [
                ("add", ("#finance-title", "#finance-amount", "#finance-member", "#finance-split", "#finance-date", "#finance-time")),
                ("contribution", ("#finance-member", "#finance-amount", "#finance-kind", "#finance-date")),
            ]:
                if kind == "contribution":
                    button(labels["settlement"]).click()
                opener = button(labels[kind])
                opener.click()
                expect(dialog.get_by_role("heading", name=labels[kind])).to_be_visible()
                dialog.evaluate("node => Promise.all(node.getAnimations().map(animation => animation.finished))")
                box = dialog.bounding_box()
                if mobile:
                    assert box["width"] == width and abs(box["y"] + box["height"] - height) <= 1, box
                    assert all(dialog.locator(field).bounding_box()["height"] >= 44 for field in fields)
                else:
                    assert abs(box["width"] - 460) <= 1, box
                    assert abs(box["x"] * 2 + box["width"] - width) <= 1, box
                positions = [dialog.locator(field).bounding_box()["y"] for field in fields]
                assert positions == sorted(set(positions)), positions
                assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
                page.screenshot(path=evidence / f"finance-{kind}-{width}.png", animations="disabled")
                page.keyboard.press("Escape")
                expect(dialog).to_have_count(0)
                expect(opener).to_be_focused()
        finally:
            api.dispose()
            ctx.close()
        print(f"PASS finance form geometry and keyboard focus {width}×{height}", flush=True)
