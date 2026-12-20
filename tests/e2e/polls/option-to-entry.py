"""Poll choices open the existing entry forms without writing a trip until Save."""
import os
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from browser import BASE, LABELS, evidence, sign_in

CASES = [
    ("activity", "itinerary", "#activity-title", "Vườn Nhật", "add_activity"),
    ("hotel", "lodging", "#section-value-name", "Pine Lodge", "add_hotel"),
    ("transit", "transport", "#section-value-name", "Airport Shuttle", "add_ride"),
    ("rentalVehicles", "transport", "#section-value-name", "Xe đạp bên hồ", "add_rental"),
]
COPY = {
    "en": dict(use="Use option", cancel="Cancel", save="Save", save_activity="Save activity",
               add_activity="Add activity", add_hotel="Add lodging", add_ride="Add ride", add_rental="Add rental"),
    "vi": dict(use="Dùng lựa chọn", cancel="Hủy", save="Lưu", save_activity="Lưu hoạt động",
               add_activity="Thêm hoạt động", add_hotel="Thêm khách sạn", add_ride="Thêm phương tiện", add_rental="Thêm xe thuê"),
}


def run(playwright, browser, width, height, lang):
    locale = "en-US" if lang == "en" else "vi-VN"
    labels, copy = LABELS[lang], COPY[lang]
    contexts = [browser.new_context(viewport={"width": width, "height": height}, locale=locale,
                                    has_touch=width < 500) for _ in range(3)]
    owner, editor, guest = (context.new_page() for context in contexts)
    errors = []
    for page in (owner, editor, guest):
        page.on("pageerror", lambda error: errors.append(str(error)))
    _, api = sign_in(playwright, owner, labels)
    email, editor_api = sign_in(playwright, editor, labels)
    created = api.post(BASE + "/api/trips", data={
        "title": "Tokyo & Kyoto · 4 ngày", "startDate": "2026-07-18", "endDate": "2026-07-21",
    })
    assert created.ok
    trip = created.json()
    url = BASE + "/trips/" + trip["id"]
    endpoint = BASE + "/api/trips/" + trip["id"]

    def snapshot():
        state = api.get(endpoint)
        assert state.ok, f"Trip snapshot returned {state.status}: {state.text()[:150]}"
        return state.json()

    for day, title in zip(trip["days"], ("Asakusa", "Gion", "Kamo", "Haneda"), strict=True):
        assert api.post(endpoint + f"/days/{day['id']}/activities", data={"title": title, "time": "09:00"}).ok
    assert api.post(endpoint + "/editors", data={"email": email}).ok
    assert editor_api.get(endpoint).json()["access"] == "editor"

    for category, _, _, name, _ in CASES:
        response = api.post(endpoint + "/polls", data={
            "title": "Poll " + category, "category": category,
            "options": [{"id": str(uuid4()), "name": text} for text in (name, "Other option")],
            "expectedRevision": snapshot()["revision"],
        })
        assert response.ok, response.status

    key = api.post(endpoint + "/share-link").json()["key"]
    guest.goto(url + "?key=" + key + "#polls")

    def expand(page, category):
        page.get_by_role("button", name=labels["expand"] + ": Poll " + category, exact=True).click()

    for index, (category, section, selector, name, heading) in enumerate(CASES):
        page = owner if index % 2 == 0 else editor
        page.goto(url + "#polls")
        # The other account may just have saved. Start from the latest trip revision.
        page.reload()
        expand(page, category)
        if index == 0:
            page.screenshot(path=evidence / f"{lang}-poll-option.png", animations="disabled")
        before = snapshot()
        choice = page.get_by_role("button", name=f"{copy['use']}: {name} (Poll {category})", exact=True)
        expect(choice).to_be_visible(timeout=3500)
        choice.click()
        expect(page).to_have_url(url + "#" + section)
        dialog = page.get_by_role("dialog")
        expect(dialog.get_by_role("heading", name=copy[heading], exact=True)).to_be_visible()
        expect(dialog.locator(selector)).to_have_value(name)
        assert snapshot() == before, "Opening the new entry must not write anything"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if index in (0, 3):
            page.screenshot(path=evidence / f"{lang}-prefilled-{category}.png", animations="disabled")

        dialog.get_by_role("button", name=copy["cancel"], exact=True).click()
        expect(dialog).to_have_count(0)
        manual_add = page.get_by_role("button", name=copy[heading], exact=True)
        expect(manual_add).to_be_focused()
        manual_add.click()
        expect(dialog.locator(selector)).to_have_value("")
        dialog.get_by_role("button", name=copy["cancel"], exact=True).click()
        assert snapshot() == before, "Cancel must leave no record"

        page.goto(url + "#polls")
        expand(page, category)
        choice.click()
        expect(dialog.locator(selector)).to_have_value(name)
        if category == "hotel":
            dialog.locator("#section-value-location").fill("Synthetic hotel address")
        if category == "transit":
            dialog.locator("#section-value-mode").select_option("car")
            dialog.locator("#section-value-start").fill("08:00")
            dialog.locator("#section-value-pickup").fill("Synthetic pickup")
        dialog.get_by_role("button", name=copy["save_activity" if category == "activity" else "save"], exact=True).click()
        expect(dialog).to_have_count(0)

        after = snapshot()
        assert after["revision"] == before["revision"] + 1
        assert after["polls"] == before["polls"] and len(after["days"]) == 4
        if category == "activity":
            assert [a["title"] for a in after["days"][0]["activities"]] == ["Asakusa", name]
        else:
            expected_kind = {"hotel": "lodging", "transit": "ride", "rentalVehicles": "rental"}[category]
            assert len([e for e in after["sectionData"]["entries"]
                        if e["kind"] == expected_kind and e["values"]["name"] == name]) == 1
        expand(guest, category)
        expect(guest.get_by_role("button", name=f"{copy['use']}: {name} (Poll {category})", exact=True)).to_have_count(0)

    navigation = snapshot()
    owner.goto(url + "#polls")
    expand(owner, "activity")
    initial_choice = owner.get_by_role("button", name=f"{copy['use']}: Vườn Nhật (Poll activity)", exact=True)
    initial_choice.click()
    expect(owner.get_by_role("dialog")).to_be_visible()
    owner.go_back()
    expect(owner).to_have_url(url + "#polls")
    expect(owner.get_by_role("dialog")).to_have_count(0)
    owner.go_forward()
    expect(owner).to_have_url(url + "#itinerary")
    expect(owner.get_by_role("dialog")).to_have_count(0)
    assert snapshot() == navigation, "Browser navigation must discard, not save or replay the draft"

    hidden = api.put(endpoint + "/sections", data={
        "sections": [{**section, "visible": False} if section["id"] == "lodging" else section
                     for section in navigation["sections"]],
        "expectedRevision": navigation["revision"],
    })
    assert hidden.ok
    owner.goto(url + "#polls")
    owner.reload()
    expand(owner, "hotel")
    expect(owner.get_by_role("button", name=f"{copy['use']}: Pine Lodge (Poll hotel)", exact=True)).to_have_count(0)
    assert not errors, errors
    api.dispose(); editor_api.dispose()
    for context in contexts:
        context.close()
    print(f"PASS {width}x{height}/{lang}: four destinations, cancel without write, owner and editor save once, viewer cannot import, Back/Forward discard, hidden destination suppressed", flush=True)


if __name__ == "__main__":
    evidence.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ["TRIPPLAN_CHROMIUM_PATH"],
                                     args=["--no-sandbox", "--disable-dev-shm-usage"])
        for profile in ((1280, 720, "en"), (390, 844, "vi")):
            run(pw, browser, *profile)
        browser.close()
