"""End-to-end general polls against disposable, loopback-only GoTrue/PostgreSQL."""
import os
import re
import runpy
from pathlib import Path
from time import time
from urllib.parse import urlsplit
from uuid import uuid4

import jwt
from playwright.sync_api import expect, sync_playwright

fixture = runpy.run_path(str(Path(__file__).resolve().parents[1] / "itinerary-settings" / "browser.py"))
BASE, evidence = fixture["BASE"], fixture["EVIDENCE"]
expect.set_options(timeout=20000)

LABELS = {
    "en": dict(signin="Sign in", password="Password", nav="Polls", add="Add poll", title="Poll title",
               options="Options (one per line)", create="Create poll", expand="Expand poll", vote="Vote",
               choice="Choice", proceed="Continue", confirm="Confirm vote", reset="Reset ballot",
               confirm_reset="Confirm reset", completed="Completed"),
    "vi": dict(signin="Đăng nhập", password="Mật khẩu", nav="Bình chọn", add="Thêm bình chọn", title="Tên bình chọn",
               options="Các lựa chọn (mỗi dòng một lựa chọn)", create="Tạo bình chọn", expand="Mở rộng bình chọn",
               vote="Bình chọn", choice="Lựa chọn", proceed="Tiếp tục", confirm="Xác nhận bình chọn",
               reset="Đặt lại phiếu", confirm_reset="Xác nhận đặt lại", completed="Hoàn tất"),
}


def sign_in(playwright, page, labels):
    provider = os.environ["TRIPPLAN_SUPABASE_AUTH_URL"]
    assert urlsplit(provider).hostname == "127.0.0.1"
    service = jwt.encode({"role": "service_role", "exp": int(time()) + 300},
                         os.environ["GOTRUE_JWT_SECRET"], algorithm="HS256")
    email, password = f"{uuid4().hex}@example.test", "TripQA-" + uuid4().hex
    admin = playwright.request.new_context(extra_http_headers={"Authorization": "Bearer " + service})
    try:
        result = admin.post(provider + "/admin/users", data={"email": email, "password": password, "email_confirm": True})
        assert result.ok, f"Synthetic identity creation returned {result.status}"
    finally:
        admin.dispose()
    page.goto(BASE)
    page.get_by_role("button", name=labels["signin"], exact=True).click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Email", exact=True).fill(email)
    dialog.get_by_label(labels["password"], exact=True).fill(password)
    with page.expect_response(lambda r: r.url == BASE + "/auth/v1/token?grant_type=password" and r.status == 200) as login:
        dialog.get_by_role("button", name=labels["signin"], exact=True).click()
    return email, playwright.request.new_context(
        extra_http_headers={"Authorization": "Bearer " + login.value.json()["access_token"]},
    )


def run(playwright, browser, width, height, locale, lang):
    labels = LABELS[lang]
    profile = "mobile-vi" if width < 500 else "desktop-en"
    settings = dict(viewport={"width": width, "height": height}, locale=locale, has_touch=width < 500)
    owner, editor, viewer = [browser.new_context(**settings) for _ in range(3)]
    owner_page, editor_page, guest = [context.new_page() for context in (owner, editor, viewer)]
    errors = []
    for page in (owner_page, editor_page, guest):
        page.on("pageerror", lambda error: errors.append(str(error)))
    _, owner_api = sign_in(playwright, owner_page, labels)
    editor_email, editor_api = sign_in(playwright, editor_page, labels)
    created = owner_api.post(BASE + "/api/trips", data={
        "title": "Tokyo & Kyoto · 4 ngày", "startDate": "2026-07-18", "endDate": "2026-07-21",
    })
    assert created.ok, f"Trip creation status: {created.status}"
    trip = created.json()
    endpoint = BASE + "/api/trips/" + trip["id"]
    url = BASE + "/trips/" + trip["id"]
    for day, activity in zip(trip["days"], ("Asakusa", "Gion", "Kamo", "Haneda"), strict=True):
        response = owner_api.post(endpoint + f"/days/{day['id']}/activities",
                                  data={"title": activity, "time": "09:00", "location": "Japan", "notes": "Synthetic trip"})
        assert response.ok
    for name in ("An", "Bình", "Chi", "Diệp"):
        rev = owner_api.get(endpoint).json()["revision"]
        assert owner_api.post(endpoint + "/members", data={"name": name, "expectedRevision": rev}).ok
    assert owner_api.post(endpoint + "/editors", data={"email": editor_email}).ok
    assert editor_api.get(endpoint).json()["access"] == "editor"  # activate the verified grant

    title = "Chọn hoạt động buổi sáng"
    options = ["Vườn Nhật", "Cầu Kamo", "Bảo tàng"]
    owner_page.goto(url + "#polls")
    nav = owner_page.get_by_role("link", name=labels["nav"], exact=True)
    expect(nav).to_have_attribute("aria-current", "page")
    add = owner_page.get_by_role("button", name=labels["add"], exact=True)
    (add.tap if width < 500 else add.click)()
    dialog = owner_page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    owner_page.screenshot(path=evidence / f"{profile}-add-poll.png", animations="disabled")
    dialog.get_by_label(labels["title"], exact=True).fill(title)
    dialog.get_by_label(labels["options"], exact=True).fill("\n".join(options))
    dialog.get_by_role("button", name=labels["create"], exact=True).click()
    expect(owner_page.get_by_text(title, exact=True).filter(visible=True)).to_be_visible()
    assert owner_page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    owner_page.screenshot(path=evidence / f"{profile}-polls.png", animations="disabled")

    def get_poll(api=owner_api):
        r = api.get(endpoint)
        assert r.ok, f"Trip read: {r.status}"
        view = r.json()
        return view, view["polls"][0]

    snap, poll = get_poll()
    assert len(snap["members"]) == 4 and len(poll["members"]) == 2
    assert len(poll["options"]) == 3 and not poll["completed"] and not poll["optionsLocked"]
    poll_path = endpoint + "/polls/" + poll["id"]
    owner_member = poll["myMemberId"]
    assert owner_member
    option_ids = [option["id"] for option in poll["options"]]

    def expand(page):
        expect(page.get_by_text(title, exact=True).filter(visible=True).first).to_be_visible()
        button = page.get_by_role("button", name=labels["expand"] + ": " + title, exact=True)
        if button.count() and button.is_visible():
            button.click()

    def cast(page, displayed):
        expand(page)
        page.get_by_role("button", name=labels["vote"] + ": " + title, exact=True).click()
        panel = page.get_by_role("dialog")
        choices = panel.get_by_label(labels["choice"], exact=True)
        choices.select_option(label=displayed)
        panel.get_by_role("button", name=labels["proceed"], exact=True).click()
        panel.get_by_role("button", name=labels["confirm"], exact=True).click()
        expect(panel).to_have_count(0)

    cast(owner_page, options[0])
    snap, poll = get_poll()
    assert poll["optionsLocked"] and not poll["completed"]
    assert next(m for m in poll["members"] if m["id"] == owner_member)["optionId"] == option_ids[0]
    duplicate = owner_api.post(poll_path + "/ballot", data={"optionId": option_ids[1], "expectedRevision": snap["revision"]})
    assert duplicate.status == 409
    forbidden = editor_api.fetch(poll_path + "/ballots/" + owner_member, method="DELETE",
                                  data={"confirm": True, "expectedRevision": snap["revision"]})
    assert forbidden.status in (403, 404)
    reset = owner_page.get_by_role("button", name=re.compile("^" + re.escape(labels["reset"]) + r":"))
    reset.click()
    dialog.get_by_role("button", name=labels["confirm_reset"], exact=True).click()
    expect(dialog).to_have_count(0)
    cast(owner_page, options[1])
    editor_page.goto(url + "#polls")
    cast(editor_page, options[2])
    snap, poll = get_poll()
    assert poll["completed"] and poll["optionsLocked"]
    assert sorted(m["optionId"] for m in poll["members"]) == sorted(option_ids[1:])
    owner_page.reload()
    expand(owner_page)
    expect(owner_page.get_by_text(labels["completed"], exact=True).filter(visible=True).first).to_be_visible()
    owner_page.screenshot(path=evidence / f"{profile}-poll-results.png", animations="disabled")

    key = owner_api.post(endpoint + "/share-link").json()["key"]
    guest.goto(url + "#key=" + key + "&section=polls")
    expand(guest)
    expect(guest.get_by_text(title, exact=True).filter(visible=True)).to_be_visible()
    expect(guest.get_by_role("button", name=labels["add"], exact=True)).to_have_count(0)
    expect(guest.get_by_role("button", name=labels["vote"] + ": " + title, exact=True)).to_have_count(0)
    viewer_json = viewer.request.get(endpoint, headers={"X-Trip-View-Key": key}).json()["polls"][0]
    assert viewer_json["myMemberId"] is None and editor_email not in str(viewer_json)

    revoke = owner_api.fetch(endpoint + "/editors", method="DELETE", data={"email": editor_email})
    assert revoke.ok
    _, retained = get_poll()
    assert retained["completed"] and retained["members"] == poll["members"]
    no_more = editor_api.post(poll_path + "/ballot", data={"optionId": option_ids[0], "expectedRevision": get_poll()[0]["revision"]})
    assert no_more.status in (403, 404)
    assert not errors, errors
    owner_api.dispose(); editor_api.dispose()
    owner.close(); editor.close(); viewer.close()
    print(f"PASS {profile}: four days, original poll form, owner reset, distinct editor ballot, viewer and completed snapshot", flush=True)


if __name__ == "__main__":
    evidence.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ["TRIPPLAN_CHROMIUM_PATH"],
                                             args=["--no-sandbox", "--disable-dev-shm-usage"])
        for p in ((1280, 720, "en-US", "en"), (390, 844, "vi-VN", "vi")):
            run(playwright, browser, *p)
        browser.close()
