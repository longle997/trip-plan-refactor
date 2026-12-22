"""Exact VND and four-day expense UI in local, disposable services."""
import os
import runpy
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

fixture = runpy.run_path(str(Path(__file__).resolve().parents[1] / "itinerary-settings" / "browser.py"))
BASE, sign_in, evidence = fixture["BASE"], fixture["real_owner_api"], fixture["EVIDENCE"]

LABELS = {
    "en": dict(signin="Sign in", password="Password", expenses="Expenses", settlement="Settlement",
               add="Add expense", title="Title", amount="Amount (VND)", payer="Paid by",
               date="Date", time="Time", save="Save expense", edit="Edit expense",
               fund="Edit initial fund", contribution="Add contribution", member="Member",
               save_contribution="Save contribution", settle="Settle up", balances="Settlement balances",
               save_fund="Save fund", split="Split", activity="Itinerary activity", delete="Delete expense", confirm_delete="Confirm delete"),
    "vi": dict(signin="Đăng nhập", password="Mật khẩu", expenses="Chi phí", settlement="Đóng góp & quyết toán",
               add="Thêm khoản chi", title="Nội dung", amount="Số tiền (VND)", payer="Người thanh toán",
               date="Ngày", time="Giờ", save="Lưu khoản chi", edit="Sửa khoản chi",
               fund="Sửa quỹ", contribution="Thêm đóng góp", member="Thành viên",
               save_contribution="Lưu đóng góp", settle="Chia tiền cuối chuyến", balances="Số dư quyết toán",
               save_fund="Lưu quỹ", split="Người tham gia", activity="Hoạt động lịch trình", delete="Xóa khoản chi", confirm_delete="Xác nhận xóa"),
}


def run(playwright, browser, width, height, locale, lang):
    labels = LABELS[lang]
    mobile = width < 500
    profile = "mobile-vi" if mobile else "desktop-en"
    context = browser.new_context(viewport={"width": width, "height": height}, locale=locale, has_touch=mobile)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    api = sign_in(playwright, page, {"sign_in": labels["signin"], "password": labels["password"]})
    response = api.post(BASE + "/api/trips", data={
        "title": "Tokyo & Kyoto · 4 ngày", "startDate": "2026-07-18", "endDate": "2026-07-21",
    })
    assert response.ok, f"trip creation: {response.status}"
    initial = response.json()
    url = BASE + "/trips/" + initial["id"]
    endpoint = BASE + "/api/trips/" + initial["id"]
    for day, title in zip(initial["days"], ("Asakusa", "Gion", "Kamo", "Haneda"), strict=True):
        assert api.post(endpoint + "/days/" + day["id"] + "/activities", data={
            "title": title, "time": "09:30", "location": "Tokyo", "notes": "Synthetic plan",
        }).ok

    def trip():
        r = api.get(endpoint)
        assert r.ok, f"trip read: {r.status}"
        return r.json()

    def write(method, path, values):
        r = api.fetch(endpoint + path, method=method, data={**values, "expectedRevision": trip()["revision"]})
        assert r.ok, f"{method} {path}: {r.status} {r.text()}"
        return r.json()

    for name in ("An", "Bình", "Chi"):
        write("POST", "/members", {"name": name})
    members = sorted(trip()["members"], key=lambda item: item["id"])
    a, b, c = [item["id"] for item in members]
    write("PUT", "/fund", {"initialAmount": "100000"})
    write("POST", "/contributions", {"memberId": a, "kind": "initial", "amount": "30000", "date": "2026-07-18"})
    write("POST", "/contributions", {"memberId": b, "kind": "additional", "amount": "20000", "date": "2026-07-19"})
    expenses = (
        ("Dinner for everyone", "100001", a, "all", [], "2026-07-18", "18:00"),
        ("Museum tickets", "20000", b, "selected", [a, b], "2026-07-19", "09:00"),
    )
    for title, amount, payer, split, participants, day, time in expenses:
        write("POST", "/expenses", {
            "title": title, "amount": amount, "payerId": payer, "splitMode": split,
            "participantIds": participants, "date": day, "time": time, "notes": "Synthetic expense", "activityId": None,
        })

    def verify(total, balance, spent_sum):
        snap = trip()
        settled = snap["finance"]["settlement"]
        assert settled["expenseTotal"] == total, settled
        assert settled["fundBalance"] == balance, settled
        assert settled["unattributedInitial"] == "70000", settled
        assert sum(int(row["spent"]) for row in settled["rows"]) == spent_sum
        assert settled["unallocatedExpense"] == "0"
        return snap, settled

    before, split = verify("120001", "-1", 120001)
    by_id = {row["memberId"]: row for row in split["rows"]}
    assert [by_id[i]["spent"] for i in (a, b, c)] == ["43334", "43334", "33333"]
    assert [by_id[i]["balance"] for i in (a, b, c)] == ["-13334", "-23334", "-33333"]
    bad = api.post(endpoint + "/expenses", data={
        "title": "Rejected amount", "amount": "5.50", "payerId": a, "splitMode": "selected",
        "participantIds": [], "date": None, "notes": "", "expectedRevision": before["revision"],
    })
    assert bad.status == 422 and trip()["revision"] == before["revision"]
    verify("120001", "-1", 120001)

    page.goto(url + "#expenses")
    expense_nav = page.get_by_role("link", name=labels["expenses"], exact=True)
    expect(expense_nav).to_have_attribute("aria-current", "page")
    expect(page.get_by_text("Dinner for everyone", exact=True).filter(visible=True)).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.screenshot(path=evidence / f"{profile}-expenses.png", animations="disabled")

    button = lambda key: page.get_by_role("button", name=labels[key], exact=True)
    (button("add").tap if mobile else button("add").click)()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    page.screenshot(path=evidence / f"{profile}-add-expense.png", animations="disabled")
    dialog.get_by_label(labels["title"], exact=True).fill("Tea for three")
    dialog.get_by_label(labels["amount"], exact=True).fill("5")
    dialog.get_by_label(labels["payer"], exact=True).select_option(a)
    dialog.get_by_label(labels["date"], exact=True).fill("2026-07-21")
    dialog.get_by_label(labels["time"], exact=True).fill("15:20")
    dialog.get_by_label(labels["split"], exact=True).select_option("selected")
    for member in members[:2]:
        dialog.get_by_role("checkbox", name=member["name"], exact=True).check()
    linked_activity = before["days"][0]["activities"][0]["id"]
    dialog.get_by_label(labels["activity"], exact=True).select_option(linked_activity)
    dialog.get_by_role("button", name=labels["save"], exact=True).click()
    expect(page.get_by_text("Tea for three", exact=True).filter(visible=True)).to_be_visible()
    saved, _ = verify("120006", "-6", 120006)
    record = next(row for row in saved["finance"]["expenses"] if row["title"] == "Tea for three")
    assert record["date"] == "2026-07-21" and record["time"] == "15:20"
    assert record["participantIds"] == [a, b] and record["activityId"] == linked_activity
    page.reload()
    expect(page.get_by_text("Tea for three", exact=True).filter(visible=True)).to_be_visible()
    verify("120006", "-6", 120006)
    action = page.get_by_role("button", name=labels["edit"] + ": Tea for three", exact=True)
    (action.tap if mobile else action.click)()
    expect(dialog.get_by_label(labels["title"], exact=True)).to_have_value("Tea for three")
    dialog.get_by_label(labels["amount"], exact=True).fill("8")
    dialog.get_by_role("button", name=labels["save"], exact=True).click()
    expect(dialog).to_have_count(0)
    verify("120009", "-9", 120009)
    page.reload()
    button("settlement").click()
    expect(button("settlement")).to_have_attribute("aria-pressed", "true")
    button("contribution").click()
    dialog.get_by_label(labels["member"], exact=True).select_option(c)
    dialog.get_by_label(labels["amount"], exact=True).fill("100")
    dialog.get_by_label(labels["date"], exact=True).fill("2026-07-21")
    dialog.get_by_role("button", name=labels["save_contribution"], exact=True).click()
    expect(dialog).to_have_count(0)
    _, result = verify("120009", "91", 120009)
    person_c = next(row for row in result["rows"] if row["memberId"] == c)
    assert person_c["contributed"] == "100"
    page.screenshot(path=evidence / f"{profile}-settlement.png", animations="disabled")
    button("settle").click()
    expect(page.get_by_text(labels["balances"], exact=True).filter(visible=True)).to_be_visible()
    page.screenshot(path=evidence / f"{profile}-balances.png", animations="disabled")

    key = api.post(endpoint + "/share-link").json()["key"]
    guest = browser.new_context(viewport={"width": width, "height": height}, locale=locale)
    viewer = guest.new_page()
    viewer.goto(url + "#key=" + key + "&section=expenses")
    expect(viewer.get_by_text("Tea for three", exact=True).filter(visible=True)).to_be_visible()
    expect(viewer.get_by_role("button", name=labels["add"], exact=True)).to_have_count(0)
    viewer.get_by_role("button", name=labels["settlement"], exact=True).click()
    expect(viewer.get_by_role("button", name=labels["contribution"], exact=True)).to_have_count(0)
    guest.close()
    # Confirmed removal affects the selected expense only.
    page.get_by_role("link", name=labels["expenses"], exact=True).click()
    expense_tab = "Khoản chi" if mobile else "Expenses"
    page.get_by_role("button", name=expense_tab, exact=True).click()
    delete = page.get_by_role("button", name=labels["delete"] + ": Tea for three", exact=True)
    (delete.tap if mobile else delete.click)()
    dialog.get_by_role("button", name=labels["confirm_delete"], exact=True).click()
    expect(dialog).to_have_count(0)
    expect(page.get_by_text("Tea for three", exact=True).filter(visible=True)).to_have_count(0)
    verify("120001", "99", 120001)
    context.close()
    api.dispose()
    assert not errors, errors
    print(f"PASS {profile}: four days, exact expense/fund/settlement totals, form input and read-only reload", flush=True)


if __name__ == "__main__":
    evidence.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ["TRIPPLAN_CHROMIUM_PATH"], args=["--no-sandbox", "--disable-dev-shm-usage"],
        )
        for profile in ((1280, 720, "en-US", "en"), (390, 844, "vi-VN", "vi")):
            run(playwright, browser, *profile)
        browser.close()
