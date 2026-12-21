"""Owner, editor and viewer journeys using isolated real Supabase Auth accounts."""
from os import environ
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from browser import BASE, authorize, check_logged_out, email_link, evidence, profiles, sign_out


def verified_account(page, labels):
    address = f"collab-{uuid4().hex[:12]}@example.test"
    password = "Qa-only-" + uuid4().hex
    page.goto(BASE)
    check_logged_out(page, labels)
    page.get_by_role("button", name=labels["signIn"], exact=True).click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_role("button", name=labels["signup"], exact=True).click()
    dialog.get_by_label(labels["name"], exact=True).fill("Synthetic traveler")
    dialog.get_by_label("Email", exact=True).fill(address)
    dialog.get_by_label(labels["password"], exact=True).fill(password)
    dialog.get_by_role("button", name=labels["signup"], exact=True).click()
    expect(dialog.get_by_role("status")).to_be_visible()
    page.goto(email_link(address, "signup", set()))
    expect(page.get_by_role("status")).to_contain_text(labels["verified"])
    page.goto(BASE)
    expect(page.get_by_role("button", name=labels["signOut"], exact=True)).to_be_visible()
    sign_out(page, labels)
    return address, {"Authorization": authorize(page, labels, address, password)}


def run(browser, profile):
    form, locale, viewport, labels = profile
    vi = form == "mobile"
    owner, editor, viewer = [browser.new_context(
        locale=locale, viewport=viewport, is_mobile=vi, has_touch=vi, device_scale_factor=1,
        permissions=["clipboard-read", "clipboard-write"],
    ) for _ in range(3)]
    try:
        p, e, v = [context.new_page() for context in (owner, editor, viewer)]
        _, owner_bearer = verified_account(p, labels)
        editor_email, editor_bearer = verified_account(e, labels)
        title = f"Synthetic sharing trip ({form})"
        created = p.request.post(BASE + "/api/trips", headers=owner_bearer, data={
            "title": title, "startDate": "2027-02-12", "endDate": "2027-02-15",
        })
        assert created.status == 201
        trip = created.json()
        path = "/trips/" + trip["id"]
        api = BASE + "/api" + path
        activity_url = api + "/days/2027-02-12/activities"
        first = None
        for index, day in enumerate(trip["days"], 1):
            response = p.request.post(api + "/days/" + day["date"] + "/activities", headers=owner_bearer, data={
                "title": f"Synthetic activity {index}", "time": "09:30",
            })
            assert response.status == 201
            if index == 1:
                first = response.json()
        p.goto(BASE + path)
        share = "Chia sẻ chuyến đi" if vi else "Share trip"
        p.get_by_role("button", name=share, exact=True).click()
        p.get_by_role("button", name="Quản lý quyền chỉnh sửa" if vi else "Manage editor access", exact=True).click()
        editor_field = p.get_by_label("Email người chỉnh sửa" if vi else "Editor email")
        editor_field.fill(editor_email)
        p.get_by_role("button", name="Cấp quyền chỉnh sửa" if vi else "Grant editor access", exact=True).click()
        expect(p.get_by_text("Đang chờ" if vi else "Pending", exact=True)).to_be_visible()

        e.goto(BASE + path)
        expect(e.get_by_role("heading", name=title, exact=True)).to_be_visible()
        expect(e.get_by_text("Quyền chỉnh sửa" if vi else "Editor access", exact=True)).to_be_visible()
        expect(e.get_by_role("button", name=share, exact=True)).to_have_count(0)
        assert len(e.request.get(BASE + "/api/trips", headers=editor_bearer).json()) == 1
        assert e.request.post(api + "/share-link", headers=editor_bearer).status == 404
        assert e.request.get(api + "/editors", headers=editor_bearer).status == 404

        e.get_by_role("button", name="Sửa hoạt động" if vi else "Edit activity", exact=True).first.click()
        dialog = e.get_by_role("dialog")
        dialog.locator("#activity-title").fill("Editor saved activity")
        with e.expect_response(lambda response: response.request.method == "PUT"
                               and response.url.startswith(api + "/days/")
                               and response.url.endswith("/activities/" + first["id"])) as saved_activity:
            dialog.get_by_role("button", name="Lưu hoạt động" if vi else "Save activity", exact=True).click()
        assert saved_activity.value.status == 200, f"Edit returned {saved_activity.value.status}"
        expect(dialog).to_have_count(0, timeout=20000)
        expect(e.get_by_text("Editor saved activity", exact=True)).to_be_visible()
        snapshot = p.request.get(api, headers=owner_bearer).json()
        update_url = activity_url + "/" + first["id"]
        stale_body = {"title": "Editor stale update", "expectedRevision": snapshot["revision"]}
        owner_body = {"title": "Owner saved a newer update", "expectedRevision": snapshot["revision"]}
        assert p.request.put(update_url, headers=owner_bearer, data=owner_body).status == 200
        assert e.request.put(update_url, headers=editor_bearer, data=stale_body).status == 409
        e.reload()
        expect(e.get_by_text("Owner saved a newer update", exact=True)).to_be_visible()
        e.screenshot(path=str(evidence / f"{form}-editor.png"), animations="disabled")

        # Reopen to refresh grant status and check access controls before any link is displayed.
        p.keyboard.press("Escape")
        p.get_by_role("button", name=share, exact=True).click()
        p.get_by_role("button", name="Quản lý quyền chỉnh sửa" if vi else "Manage editor access", exact=True).click()
        expect(p.get_by_text("Đang hoạt động" if vi else "Active", exact=True)).to_be_visible()
        p.screenshot(path=str(evidence / f"{form}-owner.png"), animations="disabled")
        p.get_by_role("button", name="Tạo liên kết" if vi else "Create link", exact=True).click()
        p.get_by_role("button", name="Xác nhận tạo liên kết" if vi else "Confirm create link", exact=True).click()
        link_field = p.get_by_label("Liên kết chỉ xem" if vi else "Read-only link", exact=True)
        expect(link_field).to_be_visible()
        first_link = link_field.input_value()
        p.get_by_role("button", name="Sao chép liên kết" if vi else "Copy link", exact=True).click()
        assert p.evaluate("navigator.clipboard.readText()") == first_link, "Copy must preserve the generated view URL"

        v.goto(first_link)
        expect(v.get_by_text("Chỉ xem" if vi else "Read-only", exact=True)).to_be_visible()
        expect(v.get_by_role("button", name="Thêm hoạt động" if vi else "Add activity", exact=True)).to_have_count(0)
        expect(v.get_by_role("button", name=share, exact=True)).to_have_count(0)
        assert v.request.post(activity_url, data={"title": "Viewer denied"}).status == 401
        v.screenshot(path=str(evidence / f"{form}-viewer.png"), animations="disabled")

        p.get_by_role("button", name="Đổi liên kết" if vi else "Rotate link", exact=True).click()
        p.get_by_role("button", name="Xác nhận đổi liên kết" if vi else "Confirm rotation", exact=True).click()
        expect(link_field).not_to_have_value(first_link)
        expect(link_field).to_be_visible()
        second_link = link_field.input_value()
        old_key = parse_qs(urlsplit(first_link).query)["key"][0]
        assert v.request.get(api, headers={"X-Trip-View-Key": old_key}).status == 404
        with v.expect_response(lambda response: response.url == api and response.status == 404):
            v.reload()
        expect(v.get_by_role("heading", name=title, exact=True)).to_have_count(0)
        v.goto(second_link)
        expect(v.get_by_text("Chỉ xem" if vi else "Read-only", exact=True)).to_be_visible()

        p.get_by_role("button", name="Thu hồi" if vi else "Revoke", exact=True).click()
        p.get_by_role("button", name="Xác nhận thu hồi" if vi else "Confirm revoke", exact=True).click()
        expect(p.get_by_text(editor_email, exact=True)).to_have_count(0)
        assert e.request.post(activity_url, headers=editor_bearer, data={"title": "Revoked attempt"}).status == 404
        assert e.request.get(BASE + "/api/trips", headers=editor_bearer).json() == []
        e.reload()
        expect(e.get_by_role("heading", name=title, exact=True)).to_have_count(0)
        result = p.request.get(api, headers=owner_bearer).json()
        assert [len(day["activities"]) for day in result["days"]] == [1, 1, 1, 1]
        assert result["days"][0]["activities"][0]["title"] == "Owner saved a newer update"
        print(f"{form}: owner grant/revoke, verified editor, anonymous viewer, copy/rotation, stale edit and four-day persistence passed", flush=True)
    finally:
        owner.close()
        editor.close()
        viewer.close()


if __name__ == "__main__":
    evidence.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=environ.get("TRIPPLAN_QA_CHROMIUM"),
                                             args=["--no-sandbox", "--disable-dev-shm-usage"])
        for profile in profiles:
            run(browser, profile)
        browser.close()
