"""Exercise Supabase email flows and private trip access on two chromium viewports."""
from email import policy
from email.parser import BytesParser
from html import unescape
from os import environ
from pathlib import Path
from re import findall
from time import monotonic, sleep
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:5173"
mailbox = Path(environ["TRIPPLAN_QA_MAILBOX"])
evidence = Path(environ["TRIPPLAN_QA_EVIDENCE"])
profiles = [
    ("desktop", "en-US", {"width": 1280, "height": 720}, {
        "signIn": "Sign in", "signOut": "Sign out", "signup": "Create account", "name": "Name",
        "password": "Password", "resend": "Resend verification email", "send": "Send email",
        "reset": "Reset password", "new": "New password", "save": "Save password",
        "verifyNotice": "Verify your email before signing in", "changed": "Password updated",
        "verified": "Email verified", "newTrip": "Create trip", "bad": "Could not complete",
        "expired": "This link could not be used",
    }),
    ("mobile", "vi-VN", {"width": 390, "height": 844}, {
        "signIn": "Đăng nhập", "signOut": "Đăng xuất", "signup": "Tạo tài khoản", "name": "Họ tên",
        "password": "Mật khẩu", "resend": "Gửi lại email xác nhận", "send": "Gửi email",
        "reset": "Đặt lại mật khẩu", "new": "Mật khẩu mới", "save": "Lưu mật khẩu",
        "verifyNotice": "Hãy xác nhận email trước khi đăng nhập", "changed": "Mật khẩu đã đổi",
        "verified": "Email đã được xác nhận", "newTrip": "Tạo chuyến đi", "bad": "Không thể hoàn tất",
        "expired": "Không thể dùng liên kết này",
    }),
]


def email_link(address, kind, used):
    deadline = monotonic() + 12
    while monotonic() < deadline:
        for path in sorted(mailbox.glob("*.eml"), key=lambda p: p.stat().st_mtime_ns, reverse=True):
            if path in used:
                continue
            message = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
            if address not in str(message["To"]):
                continue
            body = message.get_body().get_content()
            for link in findall(r'href="([^"]+)"', body):
                link = unescape(link)
                parsed = urlsplit(link)
                if parsed.netloc == "127.0.0.1:5173" and parsed.path == "/auth/v1/verify" and f"type={kind}" in parsed.query:
                    used.add(path)
                    return link
        sleep(.1)
    raise RuntimeError(f"Expected local {kind} email did not arrive (check disposable SMTP configuration)")


def sign_in(page, label, address, password):
    page.get_by_role("button", name=label["signIn"], exact=True).click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Email", exact=True).fill(address)
    dialog.get_by_label(label["password"], exact=True).fill(password)
    dialog.get_by_role("button", name=label["signIn"], exact=True).click()


def authorize(page, label, address, password):
    with page.expect_response(lambda response: response.url == BASE + "/auth/v1/token?grant_type=password"
                              and response.status == 200, timeout=12000) as result:
        sign_in(page, label, address, password)
    token = result.value.json()["access_token"]
    status = page.request.get(BASE + "/api/session", headers={"Authorization": "Bearer " + token})
    assert status.status == 200 and status.json() == {"signedIn": True}, "Verified account must have an active API session"
    expect(page.get_by_role("button", name=label["signOut"], exact=True)).to_be_visible()
    return "Bearer " + token


def sign_out(page, label):
    with page.expect_event("framenavigated", predicate=lambda frame: frame == page.main_frame, timeout=10000):
        page.get_by_role("button", name=label["signOut"], exact=True).click()
    check_logged_out(page, label)


def check_logged_out(page, label):
    expect(page.get_by_role("button", name=label["signIn"], exact=True)).to_be_visible()


def run(browser, profile, previous_trip):
    form, locale, viewport, label = profile
    suffix = uuid4().hex[:10]
    address = f"qa-{form}-{suffix}@example.test"
    password = "Qa-only-" + uuid4().hex
    newer = "Qa-only-" + uuid4().hex
    used = set()
    context = browser.new_context(locale=locale, viewport=viewport, is_mobile=form == "mobile", has_touch=form == "mobile", device_scale_factor=1)
    page = context.new_page()
    page.set_default_timeout(10000)
    page.goto(BASE)
    check_logged_out(page, label)
    page.get_by_role("button", name=label["signIn"], exact=True).click()
    dialog = page.get_by_role("dialog")
    expect(dialog.get_by_label("Email", exact=True)).to_be_focused()
    # Screenshot before filling credentials.
    page.screenshot(path=str(evidence / f"{form}-sign-in.png"), animations="disabled")
    dialog.get_by_role("button", name=label["signup"], exact=True).click()
    dialog.get_by_label(label["name"], exact=True).fill("Synthetic traveler")
    dialog.get_by_label("Email", exact=True).fill(address)
    dialog.get_by_label(label["password"], exact=True).fill(password)
    dialog.get_by_role("button", name=label["signup"], exact=True).click()
    expect(dialog.get_by_role("status")).to_be_visible()
    original = email_link(address, "signup", used)
    assert original
    assert page.request.get(BASE + "/api/trips").status == 401
    dialog.get_by_role("button", name=label["signIn"], exact=True).click()
    dialog.get_by_label(label["password"], exact=True).fill(password)
    dialog.get_by_role("button", name=label["signIn"], exact=True).click()
    expect(dialog.get_by_role("alert")).to_contain_text(label["verifyNotice"])
    dialog.get_by_role("button", name=label["resend"], exact=True).click()
    sleep(1.1)  # The isolated Auth provider enforces a one-second resend window.
    dialog.get_by_role("button", name=label["send"], exact=True).click()
    expect(dialog.get_by_role("status")).to_be_visible()
    verified = email_link(address, "signup", used)
    page.goto(verified)
    expect(page.get_by_role("status")).to_contain_text(label["verified"])
    page.goto(BASE)
    # Some verification policies start a session; explicitly sign out before testing password entry.
    try:
        expect(page.get_by_role("button", name=label["signOut"], exact=True)).to_be_visible(timeout=2500)
        sign_out(page, label)
    except AssertionError:
        pass
    check_logged_out(page, label)
    auth = authorize(page, label, address, password)
    headers = {"Authorization": auth}
    if previous_trip:
        assert page.request.get(BASE + "/api" + previous_trip, headers=headers).status == 404
        assert page.request.post(BASE + "/api" + previous_trip + "/share-link", headers=headers).status == 404
    trip = page.request.post(BASE + "/api/trips", headers=headers, data={
        "title": f"Synthetic {form} four-day trip", "startDate": "2027-02-12", "endDate": "2027-02-15",
    })
    assert trip.status == 201, trip.status
    trip_path = "/trips/" + trip.json()["id"]
    for index, day in enumerate(trip.json()["days"], 1):
        response = page.request.post(BASE + "/api" + trip_path + "/days/" + day["date"] + "/activities",
                                     headers=headers, data={"title": f"Synthetic activity {index}", "time": "09:00"})
        assert response.status == 201
    page.goto(BASE + trip_path)
    expect(page.get_by_role("heading", name=f"Synthetic {form} four-day trip", exact=True)).to_be_visible()
    page.screenshot(path=str(evidence / f"{form}-verified-trip.png"), animations="disabled", full_page=True)
    sign_out(page, label)
    assert page.request.get(BASE + "/api/session", headers=headers).json() == {"signedIn": False}
    assert page.request.get(BASE + "/api" + trip_path, headers=headers).status == 404
    assert page.request.post(BASE + "/api/trips", headers=headers, data={
        "title": "Signed out", "startDate": "2027-02-12", "endDate": "2027-02-15",
    }).status == 401
    page.goto(BASE + trip_path)
    expect(page.get_by_text(f"Synthetic {form} four-day trip", exact=True)).to_have_count(0)
    page.goto(BASE)
    page.get_by_role("button", name=label["signIn"], exact=True).click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_role("button", name=label["reset"], exact=True).click()
    dialog.get_by_label("Email", exact=True).fill(address)
    dialog.get_by_role("button", name=label["send"], exact=True).click()
    expect(dialog.get_by_role("status")).to_be_visible()
    reset = email_link(address, "recovery", used)
    page.goto(reset)
    expect(page.get_by_label(label["new"], exact=True)).to_be_visible()
    page.screenshot(path=str(evidence / f"{form}-reset.png"), animations="disabled")
    page.get_by_label(label["new"], exact=True).fill(newer)
    page.get_by_role("button", name=label["save"], exact=True).click()
    expect(page.get_by_role("status")).to_contain_text(label["changed"])
    page.goto(BASE + "/auth/recovery")
    expect(page.get_by_role("alert")).to_contain_text(label["expired"])
    page.goto(BASE)
    check_logged_out(page, label)
    sign_in(page, label, address, password)
    expect(page.get_by_role("dialog").get_by_role("alert")).to_contain_text(label["bad"])
    page.keyboard.press("Escape")
    after = authorize(page, label, address, newer)
    page.goto(BASE + trip_path)
    expect(page.get_by_role("heading", name=f"Synthetic {form} four-day trip", exact=True)).to_be_visible()
    assert [len(day["activities"]) for day in page.request.get(BASE + "/api" + trip_path,
            headers={"Authorization": after}).json()["days"]] == [1, 1, 1, 1]
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    # Kept only in a disposable process folder for the separate server-restart test.
    token = evidence.parent / "restart-token"
    token.touch(mode=0o600, exist_ok=True)
    token.write_text(after.removeprefix("Bearer "))
    context.close()
    print(f"{form}: signup, verification + resend, sign-in, owner trip, sign-out revocation, recovery, old-password rejection, four-day reopen passed", flush=True)
    return trip_path


if __name__ == "__main__":
    evidence.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=environ.get("TRIPPLAN_QA_CHROMIUM"), args=["--no-sandbox", "--disable-dev-shm-usage"])
        other_trip = None
        for viewport in profiles:
            other_trip = run(browser, viewport, other_trip)
        browser.close()
