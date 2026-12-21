"""Check account dialog presentation and keyboard behavior in both locales."""
from os import environ
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

BASE = environ.get("TRIPPLAN_BROWSER_QA_BASE", "http://127.0.0.1:5173")
OUT = Path(environ["TRIPPLAN_QA_EVIDENCE"])
PROFILES = (
    (1280, 720, "en-US", "Sign in", "Create account", "Reset password", "Resend verification email", "Close"),
    (390, 844, "vi-VN", "Đăng nhập", "Tạo tài khoản", "Đặt lại mật khẩu", "Gửi lại email xác nhận", "Đóng"),
    (320, 640, "en-US", "Sign in", "Create account", "Reset password", "Resend verification email", "Close"),
)


def run(browser, profile):
    w, h, locale, login, signup, reset, resend, close = profile
    with browser.new_context(viewport={"width": w, "height": h}, locale=locale, has_touch=w < 500, reduced_motion="reduce") as context:
        page = context.new_page()
        page.goto(BASE, wait_until="domcontentloaded")
        trigger = page.get_by_role("button", name=login, exact=True).first
        trigger.click()
        dialog = page.get_by_role("dialog")
        expect(dialog.get_by_label("Email", exact=True)).to_be_focused()
        for mode in (login, signup, reset, resend):
            if mode != login:
                dialog.get_by_role("button", name=mode, exact=True).click()
            expect(dialog.get_by_role("heading", name=mode, exact=True)).to_be_visible()
            if environ.get("CAPTURE_BASELINE") == "1":
                page.screenshot(path=OUT / f"baseline-{w}-{mode}.png", animations="disabled")
            bounds = dialog.bounding_box()
            assert bounds is not None
            if w < 500:
                assert abs(bounds["y"] + bounds["height"] - h) <= 1, f"{mode}: not anchored to bottom: {bounds}"
                assert abs(bounds["x"]) <= 1 and abs(bounds["width"] - w) <= 1, bounds
            else:
                assert abs(bounds["x"] + bounds["width"] / 2 - w / 2) <= 1, bounds
                assert abs(bounds["y"] + bounds["height"] / 2 - h / 2) <= 1, bounds
            close_bounds = dialog.get_by_role("button", name=close, exact=True).bounding_box()
            assert close_bounds and min(close_bounds["width"], close_bounds["height"]) >= 44
            assert dialog.evaluate("(dialog) => dialog.scrollWidth === dialog.clientWidth")
            page.screenshot(path=OUT / f"{w}-{mode}.png", animations="disabled")
        page.keyboard.press("Tab")
        assert dialog.evaluate("(dialog) => dialog.contains(document.activeElement)")
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        expect(trigger).to_be_focused()
        trigger.click()
        dialog.get_by_label("Email", exact=True).fill("visual-audit@example.test")
        dialog.locator('input[type=password]').fill("not-a-real-password")
        dialog.get_by_role("button", name=login, exact=True).click()
        expect(dialog.get_by_role("alert")).to_be_visible(timeout=15000)
        page.screenshot(path=OUT / f"{w}-rejected.png", animations="disabled")
        print(f"PASS {w}x{h} {locale}: four modes, focus, 44px close, rejection, no horizontal overflow", flush=True)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=environ["TRIPPLAN_QA_CHROMIUM"],
                                     args=["--no-sandbox", "--disable-dev-shm-usage"])
        for profile in (PROFILES[1], PROFILES[0], PROFILES[2]):
            run(browser, profile)
        browser.close()
