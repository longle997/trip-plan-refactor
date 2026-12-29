from unittest import TestCase
from uuid import uuid4

from fastapi.testclient import TestClient
from psycopg.errors import RaiseException

from identity_fixture import FixtureIdentity, OWNER_HEADER
from pg_fixture import create_schema
from tripplan.main import create_app
from tripplan.migrate import VERSIONS, migrate, status
from tripplan.repositories.database import PostgresDatabase


class FinanceTests(TestCase):
    def setUp(self):
        self.dsn = create_schema(self)
        self.client = self.enterContext(TestClient(
            create_app(self.dsn, identity=FixtureIdentity()), base_url="http://localhost",
            client=("127.0.0.1", 0), headers=OWNER_HEADER,
        ))
        trip = self.client.post("/api/trips", json={
            "title": "Đà Lạt bốn ngày", "startDate": "2027-02-12", "endDate": "2027-02-15",
        }).raise_for_status().json()
        self.path = f'/api/trips/{trip["id"]}'

    def snapshot(self):
        return self.client.get(self.path).raise_for_status().json()

    def write(self, verb, route, **values):
        revision = values.pop("expectedRevision", self.snapshot()["revision"])
        return self.client.request(verb, self.path + route, json={**values, "expectedRevision": revision})

    def member(self, name):
        return self.write("POST", "/members", name=name, phone="0999999999").raise_for_status().json()["id"]

    def expense(self, payer, **extra):
        return {"title": "Bữa ăn", "amount": "10", "date": "2027-02-12", "payerId": payer,
                "splitMode": "all", "participantIds": [], "notes": "Synthetic", **extra}

    def contribute(self, member, **extra):
        return {"memberId": member, "kind": "initial", "amount": "7", "date": "2027-02-12", **extra}

    def test_manual_receipt_saved_atomically_and_scoped_to_the_expense(self):
        from base64 import b64encode
        from io import BytesIO

        from PIL import Image

        def upload(image_format, mime, colour):
            buffer = BytesIO()
            with Image.new("RGB", (12, 8), colour) as picture:
                picture.save(buffer, format=image_format)
            return {"mimeType": mime, "dataBase64": b64encode(buffer.getvalue()).decode("ascii")}

        payer = self.member("An")
        initial = self.snapshot()
        first = self.write("POST", "/expenses", **self.expense(
            payer, receipt=upload("GIF", "image/gif", "red"),
        ))
        self.assertEqual(first.status_code, 201, first.text[:450])
        state = first.json()
        identifier = state["finance"]["expenses"][0]["id"]
        route = f"/expenses/{identifier}"
        listing = self.client.get(self.path + "/attachments").raise_for_status().json()
        self.assertEqual(len(listing), 1)
        self.assertEqual(listing[0]["expenseId"], identifier)
        self.assertEqual(listing[0]["mimeType"], "image/png")
        attachment_path = self.path + "/attachments/" + listing[0]["id"]
        picture = self.client.get(attachment_path).raise_for_status()
        self.assertIn("no-store", picture.headers["cache-control"])
        self.assertEqual(picture.headers["x-content-type-options"], "nosniff")
        self.assertTrue(picture.content.startswith(b"\x89PNG\r\n\x1a\n"))
        other_trip = self.client.post("/api/trips", json={
            "title": "Another four-day trip", "startDate": "2027-02-12", "endDate": "2027-02-15",
        }).raise_for_status().json()["id"]
        self.assertEqual(self.client.get(f"/api/trips/{other_trip}/attachments/{listing[0]['id']}").status_code, 404)
        png = upload("PNG", "image/png", "blue")
        self.assertEqual(self.write("PUT", route, expectedRevision=initial["revision"], **self.expense(
            payer, receipt=png,
        )).status_code, 409)
        malformed = self.write("PUT", route, **self.expense(
            payer, amount="300", receipt={**png, "mimeType": "image/jpeg"},
        ))
        self.assertEqual(malformed.status_code, 422)
        self.assertNotIn(png["dataBase64"], malformed.text)
        wrong_format = self.write("PUT", route, **self.expense(
            payer, receipt={**png, "mimeType": "image/svg+xml"},
        ))
        self.assertEqual(wrong_format.status_code, 422)
        self.assertNotIn(png["dataBase64"], wrong_format.text)
        self.assertEqual(self.snapshot(), state)
        self.assertEqual(self.client.get(self.path + "/attachments").json(), listing)
        self.write("PUT", route, **self.expense(payer, amount="11")).raise_for_status()
        self.assertEqual(self.client.get(self.path + "/attachments").json(), listing)
        self.write("PUT", route, **self.expense(payer, amount="12", receipt=png)).raise_for_status()
        updated = self.client.get(self.path + "/attachments").json()
        self.assertEqual(len(updated), 1)
        self.assertNotEqual(updated[0]["id"], listing[0]["id"])
        self.assertEqual(self.client.get(attachment_path).status_code, 404)
        current = self.path + "/attachments/" + updated[0]["id"]
        key = self.client.post(self.path + "/share-link").raise_for_status().json()["key"]
        with TestClient(self.client.app, base_url="http://localhost", client=("127.0.0.1", 0)) as viewer:
            self.assertEqual(viewer.get(current).status_code, 404)
            share_header = {"X-Trip-View-Key": key}
            self.assertEqual(viewer.get(current, headers=share_header).status_code, 200)
            self.assertEqual(viewer.put(self.path + route, headers=share_header, json=self.expense(
                payer, receipt=png, expectedRevision=self.snapshot()["revision"],
            )).status_code, 401)
        self.write("DELETE", route, confirm=True).raise_for_status()
        self.assertEqual(self.client.get(self.path + "/attachments").json(), [])

    def test_exact_totals_and_remainder_conservation_above_js_safe_range(self):
        blank = self.snapshot()
        self.assertEqual(blank["sections"][2], {"id":"expenses","visible":True})
        self.assertEqual(blank["finance"], {"expenses": [], "fund": {"initialAmount":"0","contributions":[]},
                         "settlement":{"expenseTotal":"0","fundBalance":"0","unattributedInitial":"0",
                                       "unallocatedExpense":"0","rows":[]}})
        people = sorted(self.member(name) for name in ["An", "Bình", "Chi"])
        self.write("PUT", "/fund", initialAmount="9007199254740995").raise_for_status()
        self.write("POST", "/contributions", **self.contribute(people[0])).raise_for_status()
        self.write("POST", "/contributions", **self.contribute(people[1], kind="additional", amount="19", date=None)).raise_for_status()
        first = self.write("POST", "/expenses", **self.expense(people[2]))
        self.assertEqual(first.status_code, 201, first.text)
        result = self.write("POST", "/expenses", **self.expense(
            people[0], title="Vé", amount="9007199254740995", splitMode="selected",
            participantIds=[people[2], people[0]], activityId=None,
        )).raise_for_status().json()["finance"]
        self.assertEqual(result["settlement"]["expenseTotal"], "9007199254741005")
        self.assertEqual(result["settlement"]["fundBalance"], "9")
        self.assertEqual(result["settlement"]["unattributedInitial"], "9007199254740988")
        self.assertEqual(result["settlement"]["unallocatedExpense"], "0")
        self.assertEqual(result["settlement"]["rows"], [
            {"memberId": people[0], "name": next(m["name"] for m in self.snapshot()["members"] if m["id"] == people[0]),
             "spent":"4503599627370502","contributed":"7","balance":"-4503599627370495"},
            {"memberId": people[1], "name": next(m["name"] for m in self.snapshot()["members"] if m["id"] == people[1]),
             "spent":"3","contributed":"19","balance":"16"},
            {"memberId": people[2], "name": next(m["name"] for m in self.snapshot()["members"] if m["id"] == people[2]),
             "spent":"4503599627370500","contributed":"0","balance":"-4503599627370500"},
        ])
        self.assertEqual(result["expenses"][1]["participantIds"], [people[0], people[2]])

    def test_initial_cap_rejected_atomically_and_contribution_confirmation(self):
        an = self.member("An")
        self.write("PUT", "/fund", initialAmount="10").raise_for_status()
        initial = self.write("POST", "/contributions", **self.contribute(an)).raise_for_status().json()
        first = initial["finance"]["fund"]["contributions"][0]["id"]
        for bad in (
            lambda: self.write("POST", "/contributions", **self.contribute(an, amount="4")),
            lambda: self.write("PUT", "/fund", initialAmount="6"),
            lambda: self.write("PUT", f"/contributions/{first}", **self.contribute(an, amount="11")),
        ):
            self.assertEqual(bad().status_code, 422)
            self.assertEqual(self.snapshot(), initial)
        changed = self.write("PUT", f"/contributions/{first}", **self.contribute(an, kind="additional")).raise_for_status().json()
        self.assertEqual(changed["finance"]["settlement"]["fundBalance"], "17")
        self.assertEqual(self.write("DELETE", f"/contributions/{first}").status_code, 422)
        removed = self.write("DELETE", f"/contributions/{first}", confirm=True).raise_for_status().json()
        self.assertEqual(removed["finance"]["settlement"]["fundBalance"], "10")

    def test_historical_names_live_all_split_and_invalid_new_references(self):
        an, binh = self.member("An"), self.member("Bình")
        first = self.write("POST", "/expenses", **self.expense(an)).raise_for_status().json()
        all_id = first["finance"]["expenses"][0]["id"]
        second = self.write("POST", "/expenses", **self.expense(
            binh, splitMode="selected", participantIds=[an],
        )).raise_for_status().json()
        selected_id = second["finance"]["expenses"][1]["id"]
        contributed = self.write("POST", "/contributions", **self.contribute(an, kind="additional")).raise_for_status().json()
        deposit_id = contributed["finance"]["fund"]["contributions"][0]["id"]
        for identifier in (an, binh):
            self.write("DELETE", f"/members/{identifier}", confirm=True).raise_for_status()
        finance = self.snapshot()["finance"]
        self.assertEqual(finance["expenses"][0]["payerName"], "An")
        self.assertEqual(finance["expenses"][1]["payerName"], "Bình")
        self.assertEqual(finance["fund"]["contributions"][0]["memberName"], "An")
        self.assertEqual(finance["settlement"]["unallocatedExpense"], "10")
        self.assertEqual(finance["settlement"]["expenseTotal"], "20")
        self.assertEqual(finance["settlement"]["rows"], [
            {"memberId":an,"name":"An","spent":"10","contributed":"7","balance":"-3"},
        ])
        self.assertEqual(self.write("POST", "/expenses", **self.expense(an)).status_code, 422)
        self.assertEqual(self.write("POST", "/contributions", **self.contribute(an, kind="additional")).status_code, 422)
        chi = self.member("Chi")
        self.assertEqual(self.write("PUT", f"/expenses/{all_id}", **self.expense(
            chi, splitMode="selected", participantIds=[binh],
        )).status_code, 422)
        self.write("PUT", f"/expenses/{selected_id}", **self.expense(
            binh, splitMode="selected", participantIds=[an], notes="Keep old identities",
        )).raise_for_status()
        self.write("PUT", f"/contributions/{deposit_id}", **self.contribute(an, kind="additional", date=None)).raise_for_status()
        self.assertEqual(self.snapshot()["finance"]["settlement"]["unallocatedExpense"], "0")
        self.assertEqual(next(row for row in self.snapshot()["finance"]["settlement"]["rows"]
                              if row["memberId"] == chi)["spent"], "10")

    def test_invalid_fields_stale_writes_viewer_privacy_and_logical_unlink(self):
        payer = self.member("An")
        day = self.snapshot()["days"][0]["id"]
        activity = self.client.post(self.path + f"/days/{day}/activities", json={
            "title": "Ăn tối",
        }).raise_for_status().json()["id"]
        baseline = self.snapshot()
        for invalid in (
            {"amount":"0"}, {"amount":"-1"}, {"amount":"0.5"}, {"amount":"01"}, {"amount":1},
            {"amount":"1" * 31}, {"time":"25:30"}, {"date":"2027-02-30"}, {"date":"2027-02-12T00:00:00"},
            {"payerId":str(uuid4())}, {"participantIds":[payer]}, {"activityId":str(uuid4())},
            {"splitMode":"selected"}, {"splitMode":"selected","participantIds":[payer,payer]},
        ):
            self.assertEqual(self.write("POST", "/expenses", **self.expense(payer, **invalid)).status_code, 422)
        self.assertEqual(self.snapshot(), baseline)
        linked = self.write("POST", "/expenses", **self.expense(payer, activityId=activity, time="09:30", date=None)).raise_for_status().json()
        row = linked["finance"]["expenses"][0]
        self.assertEqual((row["date"], row["time"]), (None, "09:30"))
        endpoint = "/expenses/" + row["id"]
        self.assertEqual(self.write("PUT", endpoint, **self.expense(payer), expectedRevision=baseline["revision"]).status_code, 409)
        token = self.client.post(self.path + "/share-link").raise_for_status().json()["key"]
        with TestClient(self.client.app, base_url="http://localhost", client=("127.0.0.1", 0)) as viewer:
            header = {"X-Trip-View-Key":token}
            viewed = viewer.get(self.path, headers=header).raise_for_status().json()
            self.assertEqual(viewed["finance"], linked["finance"])
            self.assertEqual(viewed["members"][0]["phone"], "")
            self.assertEqual(viewer.post(self.path + "/expenses", headers=header, json=self.expense(
                payer, expectedRevision=linked["revision"],
            )).status_code, 401)
        self.write("DELETE", f"/days/{day}/activities/{activity}", confirm=True).raise_for_status()
        restored = self.snapshot()["finance"]["expenses"][0]
        self.assertEqual(restored, {**row, "activityId":None})
        self.assertEqual(self.write("DELETE", endpoint).status_code, 422)
        self.assertEqual(self.write("DELETE", endpoint, confirm=1).status_code, 422)
        self.assertEqual(self.write("DELETE", endpoint, confirm=True).raise_for_status().json()["finance"]["expenses"], [])

    def test_finance_migration_guard_refuses_to_discard_saved_money(self):
        self.write("PUT", "/fund", initialAmount="500").raise_for_status()
        with self.assertRaisesRegex(RaiseException, "saved finance"):
            migrate(PostgresDatabase(self.dsn), 10)
        self.assertEqual(status(PostgresDatabase(self.dsn))[-1], VERSIONS[-1])
        self.assertEqual(self.snapshot()["finance"]["fund"]["initialAmount"], "500")

    def test_foreign_finance_references_are_rejected_and_legacy_navigation_preserves_expenses(self):
        other = self.client.post("/api/trips", json={
            "title": "Separate trip", "startDate": "2027-02-12", "endDate": "2027-02-15",
        }).raise_for_status().json()
        other_path = f'/api/trips/{other["id"]}'
        foreign_member = self.client.post(other_path + "/members", json={
            "name": "Unrelated", "expectedRevision": other["revision"],
        }).raise_for_status().json()["id"]
        foreign_activity = self.client.post(
            other_path + f'/days/{other["days"][0]["id"]}/activities', json={"title": "Visit"}
        ).raise_for_status().json()["id"]
        an = self.member("An")
        before = self.snapshot()
        for draft in (
            self.expense(foreign_member), self.expense(an, activityId=foreign_activity),
            self.expense(an, splitMode="selected", participantIds=[foreign_member]),
        ):
            self.assertEqual(self.write("POST", "/expenses", **draft).status_code, 422)
        self.assertEqual(self.write("POST", "/contributions", **self.contribute(
            foreign_member, kind="additional",
        )).status_code, 422)
        self.assertEqual(self.snapshot(), before)
        sections = [{"id": "expenses", "visible": False}] + [s for s in before["sections"] if s["id"] != "expenses"]
        self.write("PUT", "/sections", sections=sections).raise_for_status()
        legacy = list(reversed(sections[1:]))
        latest = self.write("PUT", "/sections", sections=legacy).raise_for_status().json()
        self.assertEqual(latest["sections"], [sections[0], *legacy])

    def test_old_saved_custom_order_gets_expenses_after_members_without_other_changes(self):
        from psycopg.types.json import Jsonb

        initial = self.snapshot()
        custom = self.write("POST", "/custom-sections", title="Custom", columns=[],
                            confirmRemovedIds=[]).raise_for_status().json()["sectionData"]["customSections"][0]["id"]
        previous = [
            {"id":custom,"visible":False}, {"id":"lodging","visible":True},
            {"id":"members","visible":False}, {"id":"itinerary","visible":True},
            {"id":"favorites","visible":True}, {"id":"transport","visible":False},
        ]
        with PostgresDatabase(self.dsn).connect() as conn:
            conn.execute("UPDATE trips SET workspace_sections = %s WHERE id = %s", (Jsonb(previous), initial["id"]))
        self.assertEqual(self.snapshot()["sections"], [
            *previous[:3], {"id":"expenses","visible":True}, *previous[3:], {"id":"polls","visible":True},
        ])

    def test_expense_custom_columns_do_not_change_settlement(self):
        payer = self.member("An")
        column = str(uuid4())
        columns = [{"id": column, "label": "Nơi", "kind": "location", "options": []}]
        saved = self.client.put(self.path + "/section-columns/expense", json={
            "columns": columns, "confirmRemovedIds": [],
            "expectedRevision": self.snapshot()["revision"],
        })
        self.assertEqual(saved.status_code, 200, saved.text[:400])
        self.assertEqual(saved.json()["sectionData"]["builtinColumns"]["expense"], columns)
        before = self.write("POST", "/expenses", **self.expense(payer, values={column: "Chợ Đà Lạt"}))
        self.assertEqual(before.status_code, 201, before.text[:400])
        finance = before.json()["finance"]
        self.assertEqual(finance["expenses"][0]["values"][column], "Chợ Đà Lạt")
        settlement = finance["settlement"]
        renamed = self.client.put(self.path + "/section-columns/expense", json={
            "columns": [{**columns[0], "label": "Địa điểm"}], "confirmRemovedIds": [],
            "expectedRevision": self.snapshot()["revision"],
        }).raise_for_status().json()
        self.assertEqual(renamed["finance"]["settlement"], settlement)
        self.assertEqual(renamed["finance"]["expenses"][0]["values"][column], "Chợ Đà Lạt")
        cleared = self.client.put(self.path + "/section-columns/expense", json={
            "columns": [], "confirmRemovedIds": [column],
            "expectedRevision": self.snapshot()["revision"],
        }).raise_for_status().json()
        self.assertEqual(cleared["finance"]["expenses"][0]["values"], {})
        self.assertEqual(cleared["finance"]["settlement"], settlement)
