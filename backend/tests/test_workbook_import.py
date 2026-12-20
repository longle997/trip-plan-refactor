from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

from identity_fixture import FixtureIdentity, OWNER_HEADER
from pg_fixture import create_schema
from psycopg.errors import RaiseException
from tripplan.main import create_app
from tripplan.migrate import VERSIONS, migrate, status
from tripplan.models.collaboration import Principal
from tripplan.repositories.database import PostgresDatabase


def row(number, **data):
    return {"row": number, "data": data}


class WorkbookIdentity(FixtureIdentity):
    ids = {token: uuid4() for token in ("workbook-editor", "workbook-outsider")}

    def principal(self, token):
        return Principal(self.ids[token], f"{token}@example.test") if token in self.ids else super().principal(token)


class WorkbookImportTests(TestCase):
    def setUp(self):
        self.dsn = create_schema(self)
        self.client = self.enterContext(TestClient(
            create_app(self.dsn, identity=WorkbookIdentity()), base_url="http://localhost",
            client=("127.0.0.1", 0), headers=OWNER_HEADER,
        ))
        trip = self.client.post("/api/trips", json={
            "title": "Chuyến Đà Lạt", "startDate": "2027-02-12", "endDate": "2027-02-15",
        }).raise_for_status().json()
        self.trip = f'/api/trips/{trip["id"]}'

    def read(self):
        return self.client.get(self.trip).raise_for_status().json()

    def import_book(self, sheets, mode="replace", **extra):
        return self.client.post(self.trip + "/workbook-import", json={
            "mode": mode, "expectedRevision": self.read()["revision"], "sheets": sheets, **extra,
        })

    def seed_lodging(self):
        return self.client.post(self.trip + "/section-entries", json={
            "kind":"lodging", "sectionId":None, "values":{"name":"Stay","location":"Đà Lạt"},
            "expectedRevision":self.read()["revision"],
        }).raise_for_status().json()

    def manual_expense(self, payer, activity_id=None):
        return self.client.post(self.trip + "/expenses", json={
            "title":"Manual","amount":"15","payerId":payer,"splitMode":"all","participantIds":[],
            "activityId": activity_id,
            "expectedRevision":self.read()["revision"],
        }).raise_for_status().json()

    def test_request_size_limit_and_validation_never_echo_the_image(self):
        before = self.read()
        private_data = "private-image-base64-not-for-a-response"
        invalid = self.import_book({"expenses": []}, attachments=[
            {"sheet": "expenses", "row": 2, "mimeType": "invalid-type", "dataBase64": private_data},
        ])
        self.assertEqual(invalid.status_code, 422, invalid.text)
        self.assertNotIn(private_data, invalid.text)
        self.assertTrue(all(set(item) == {"type", "loc"} for item in invalid.json()["detail"]))
        endpoint = self.trip + "/workbook-import"
        with patch("tripplan.endpoints.workbook._MAX_WORKBOOK_BODY_BYTES", 10):
            self.assertEqual(self.client.post(endpoint, content=b"x" * 11).status_code, 413)
            self.assertEqual(self.client.post(endpoint, content=iter([b"12345", b"678901"])).status_code, 413)
        self.assertEqual(self.read(), before)

    def test_itinerary_replacement_unlinks_but_preserves_an_omitted_expense(self):
        imported = self.import_book({
            "activities": [row(2, day=1, title="Original stop")],
            "people": [row(2, name="An")],
        }).raise_for_status().json()
        before = self.manual_expense(imported["members"][0]["id"], imported["days"][0]["activities"][0]["id"])
        expense = before["finance"]["expenses"][0]
        self.assertIsNotNone(expense["activityId"])
        after = self.import_book({
            "activities": [row(2, day=1, title="Replacement stop")],
        }).raise_for_status().json()
        self.assertEqual(after["finance"]["expenses"], [{**expense, "activityId": None}])
        self.assertEqual(after["finance"]["settlement"], before["finance"]["settlement"])

    def test_all_eight_sheets_and_explicit_absence_and_empty_replace(self):
        self.seed_lodging()
        custom = self.client.post(self.trip + "/custom-sections", json={
            "title":"Budget checklist","columns":[],"expectedRevision":self.read()["revision"],
        }).raise_for_status().json()["sectionData"]["customSections"][0]["id"]
        before = self.read()
        sheets = {
            "activities": [row(i + 1, day=i, date=f"2027-02-{i + 11}", dayPart="morning",
                               title=f"Visit {i}", time="06:30", notes="Note", location="Hill") for i in range(1, 5)],
            "people": [row(3, name="Ngọc Anh", phone="0900000001")],
            "expenses": [row(7, title="Vé", amount="9007199254740993", date=None, payerName="ngỌC   anh")],
            "hotels": [row(2, name="Nhà Thông", location="Đà Lạt", phone="0900000002")],
            "transit": [row(2, mode="car", start="09:00", pickup="Bến", date="2027-02-12")],
            "rentalVehicles": [row(2, name="Thuê xe", pickupDate="2027-02-12", returnDate="2027-02-15")],
            "checkIns": [row(2, name="Hồ", fee="0")],
            "foodPlaces": [row(2, name="Bánh căn", opens="08:00", closes="18:00", price="50", eaten="yes")],
        }
        result = self.import_book(sheets).raise_for_status().json()
        self.assertEqual(result["revision"], before["revision"] + 1)
        self.assertEqual([day["date"] for day in result["days"]], ["2027-02-12","2027-02-13","2027-02-14","2027-02-15"])
        self.assertEqual(result["days"][2]["activities"][0]["title"], "Visit 3")
        self.assertEqual(result["days"][0]["activities"][0]["dayPart"], "morning")
        self.assertEqual(result["sectionData"]["customSections"][0]["id"], custom)
        self.assertEqual([entry["kind"] for entry in result["sectionData"]["entries"]],
                         ["lodging", "ride", "rental", "check-in", "food"])
        expense = result["finance"]["expenses"][0]
        self.assertEqual(expense["payerId"], result["members"][0]["id"])
        self.assertEqual(expense["amount"], "9007199254740993")
        self.assertEqual(result["finance"]["settlement"]["expenseTotal"], expense["amount"])
        selective = self.import_book({"hotels": [], "activities": []}).raise_for_status().json()
        self.assertEqual(selective["days"], [{"id":selective["days"][0]["id"],"date":None,"activities":[]}])
        self.assertEqual(selective["finance"], result["finance"])
        self.assertEqual(selective["members"], result["members"])
        self.assertEqual(selective["sectionData"]["entries"], result["sectionData"]["entries"][1:])
        self.assertEqual(self.read(), selective)

    def test_stale_ambiguous_or_invalid_workbook_changes_nothing(self):
        before = self.seed_lodging()
        # Later worksheet errors must roll back replacement of earlier tabs and any revision.
        payload = {"activities": [], "hotels": [], "people": [
            row(2, name="An"), row(5, name=" AN "),
        ], "expenses": [row(9, title="Meal", amount="20", date=None, payerName="An")]}
        response = self.import_book(payload)
        self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(response.json()["detail"]["sheet"], "expenses")
        self.assertEqual(response.json()["detail"]["row"], 9)
        self.assertEqual(response.json()["detail"]["code"], "payer_ambiguous")
        self.assertEqual(self.read(), before)
        response = self.import_book({"activities": [], "foodPlaces":[row(8, name="Broken", opens="10:00")]})
        self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(response.json()["detail"]["row"], 8)
        self.assertEqual(response.json()["detail"]["code"], "invalid_entry")
        self.assertEqual(self.read(), before)
        self.assertEqual(self.import_book({"hotels":[]}, expectedRevision=before["revision"] - 1).status_code, 409)
        self.assertEqual(self.import_book({"hotels":[]}, mode="append").status_code, 422)
        self.assertEqual(self.import_book({}).status_code, 422)
        self.assertEqual(self.import_book({"unknown":[]}).status_code, 422)
        self.assertEqual(self.import_book({"hotels":None}).status_code, 422)
        self.assertEqual(self.read(), before)

    def test_append_days_are_new_and_reject_duplicate_dates_atomically(self):
        before = self.read()
        rejected = self.import_book({
            "activities":[row(3, day=1, date="2027-02-12", title="Date already used")],
            "hotels":[row(2, name="No side effect", location="Town")],
        }, mode="append")
        self.assertEqual(rejected.status_code, 422, rejected.text)
        self.assertEqual(rejected.json()["detail"]["row"], 3)
        self.assertEqual(rejected.json()["detail"]["code"], "duplicate_date")
        self.assertEqual(self.read(), before)
        appended = self.import_book({
            "activities":[row(4, day=2, date="2027-02-16", title="New day")],
            "hotels":[],
        }, mode="append").raise_for_status().json()
        self.assertEqual(appended["days"][:4], before["days"])
        self.assertIsNone(appended["days"][4]["date"])
        self.assertEqual(appended["days"][5]["activities"][0]["title"], "New day")

    def test_settlement_restrictions_survive_deleted_manual_rows_and_preserve_fund(self):
        seed = self.import_book({"people":[row(2, name="An")]}).raise_for_status().json()
        payer = seed["members"][0]["id"]
        manual = self.manual_expense(payer)
        expense_id = manual["finance"]["expenses"][0]["id"]
        self.client.request("DELETE", self.trip + "/expenses/" + expense_id, json={
            "confirm":True, "expectedRevision":manual["revision"],
        }).raise_for_status()
        before = self.read()
        self.assertEqual(before["finance"]["expenses"], [])
        for mode in ("append","replace"):
            response = self.import_book({"people":[row(3, name="Other")]}, mode)
            self.assertEqual(response.status_code, 422, response.text)
            self.assertEqual(response.json()["detail"]["sheet"], "people")
            self.assertEqual(response.json()["detail"]["code"], "settlement_members")
        rejected = self.import_book({"expenses":[]})
        self.assertEqual(rejected.status_code, 422)
        self.assertEqual(rejected.json()["detail"]["code"], "settlement_expenses")
        self.assertEqual(self.read(), before)
        allowed = self.import_book({"expenses":[row(2, title="Vé", amount="5", payerName="An")]}, "append")
        self.assertEqual(allowed.status_code, 200, allowed.text)

    def test_viewer_and_unrelated_user_cannot_import(self):
        before = self.read()
        key = self.client.post(self.trip + "/share-link").raise_for_status().json()["key"]
        payload = {"mode":"replace","expectedRevision":before["revision"],"sheets":{"activities":[]}}
        with TestClient(self.client.app, base_url="http://localhost", client=("127.0.0.1", 0)) as viewer:
            response = viewer.post(self.trip + "/workbook-import", headers={"X-Trip-View-Key":key}, json=payload)
        self.assertEqual(response.status_code, 401)
        unrelated = self.client.post(self.trip + "/workbook-import", headers={
            "Authorization":"Bearer workbook-outsider", "X-Trip-View-Key":key,
        }, json=payload)
        self.assertEqual(unrelated.status_code, 404)
        self.assertEqual(self.read(), before)
        self.client.post(self.trip + "/editors", json={"email":"workbook-editor@example.test"}).raise_for_status()
        editor_header = {"Authorization":"Bearer workbook-editor"}
        opened = self.client.get(self.trip, headers=editor_header).raise_for_status().json()
        self.assertEqual(opened["access"], "editor")
        edited = self.client.post(self.trip + "/workbook-import", headers=editor_header, json={
            **payload, "expectedRevision":opened["revision"], "sheets":{"checkIns":[row(2, name="Hồ")]},
        }).raise_for_status().json()
        self.assertEqual(edited["access"], "editor")
        self.assertEqual(edited["sectionData"]["entries"][0]["values"]["name"], "Hồ")

    def test_v13_backfills_finance_history_and_refuses_a_lossy_downgrade(self):
        database = PostgresDatabase(create_schema(self, apply=False))
        migrate(database, 12)
        trip, person, expense = uuid4(), uuid4(), uuid4()
        with database.connect() as conn:
            conn.execute("INSERT INTO trips (id, title, start_date, end_date) VALUES (%s, 'Existing', '2027-01-01', '2027-01-01')", (trip,))
            conn.execute("INSERT INTO trip_members (trip_id, id, name) VALUES (%s, %s, 'An')", (trip, person))
            conn.execute("INSERT INTO trip_expenses (trip_id, id, title, amount, payer_id, split_mode) VALUES (%s, %s, 'Meal', 100, %s, 'all')",
                         (trip, expense, person))
        self.assertEqual(migrate(database, VERSIONS[-1]), VERSIONS)
        with database.connect() as conn:
            self.assertTrue(conn.execute("SELECT settlement_started FROM trips WHERE id = %s", (trip,)).fetchone()["settlement_started"])
            conn.execute("DELETE FROM trip_expenses WHERE id = %s", (expense,))
        with self.assertRaisesRegex(RaiseException, "settlement history"):
            migrate(database, 12)
        self.assertEqual(status(database), VERSIONS)
