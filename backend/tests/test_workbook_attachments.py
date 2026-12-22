import base64
from io import BytesIO
from unittest import TestCase
from uuid import uuid4

from fastapi.testclient import TestClient
from PIL import Image
from psycopg.errors import RaiseException

from identity_fixture import FixtureIdentity, OWNER_HEADER
from pg_fixture import create_schema
from tripplan.main import create_app
from tripplan.migrate import VERSIONS, migrate, status
from tripplan.models.collaboration import Principal
from tripplan.repositories.database import PostgresDatabase


def picture(kind):
    blob = BytesIO()
    Image.new("RGB", (2, 2), "#205040").save(blob, format=kind)
    return blob.getvalue()


def attachment(sheet, row, blob, mime_type="image/png"):
    return {"sheet": sheet, "row": row, "mimeType": mime_type,
            "dataBase64": base64.b64encode(blob).decode("ascii")}


class AttachmentIdentity(FixtureIdentity):
    editor = Principal(uuid4(), "image-editor@example.test")

    def principal(self, token):
        return self.editor if token == "asset-editor" else super().principal(token)


class WorkbookAttachmentTests(TestCase):
    def setUp(self):
        self.dsn = create_schema(self)
        self.app = create_app(self.dsn, identity=AttachmentIdentity())
        self.owner = self.enterContext(TestClient(
            self.app, base_url="http://localhost", client=("127.0.0.1", 0), headers=OWNER_HEADER,
        ))
        self.guest = TestClient(self.app, base_url="http://localhost", client=("127.0.0.1", 0))
        self.addCleanup(self.guest.close)
        self.trip = self.create_trip()
        self.sheets = {
            "people": [{"row": 2, "data": {"name": "An"}}],
            "expenses": [{"row": 6, "data": {"title": "Meal", "amount": "20", "payerName": "An"}}],
            "hotels": [{"row": 8, "data": {"name": "Hotel", "location": "Đà Lạt"}}],
            "foodPlaces": [{"row": 3, "data": {"name": "Cafe", "price": "10"}}],
        }
        self.png = picture("PNG")
        self.jpeg = picture("JPEG")

    def create_trip(self):
        item = self.owner.post("/api/trips", json={
            "title": "Trip album", "startDate": "2027-02-12", "endDate": "2027-02-13",
        }).raise_for_status().json()
        return f'/api/trips/{item["id"]}'

    def import_workbook(self, sheets, pictures):
        revision = self.owner.get(self.trip).raise_for_status().json()["revision"]
        return self.owner.post(self.trip + "/workbook-import", json={
            "mode": "replace", "expectedRevision": revision, "sheets": sheets, "attachments": pictures,
        })

    def test_bind_images_to_real_rows_guard_reads_and_cascade_on_replacement(self):
        photos = [
            attachment("hotels", 8, self.png), attachment("hotels", 8, self.jpeg, "image/jpeg"),
            attachment("expenses", 6, self.png), attachment("foodPlaces", 3, self.png),
        ]
        trip = self.import_workbook(self.sheets, photos).raise_for_status().json()
        assets_url = self.trip + "/attachments"
        listing = self.owner.get(assets_url).raise_for_status().json()
        self.assertEqual(len(listing), 4)
        hotel_id = next(item["id"] for item in trip["sectionData"]["entries"] if item["kind"] == "lodging")
        self.assertEqual([item["entryId"] for item in listing if item["sheet"] == "hotels"], [hotel_id] * 2)
        self.assertEqual([item["expenseId"] for item in listing if item["sheet"] == "expenses"],
                         [trip["finance"]["expenses"][0]["id"]])
        jpeg = next(item for item in listing if item["mimeType"] == "image/jpeg")
        self.assertEqual(set(jpeg), {"id", "entryId", "sheet", "mimeType", "sizeBytes"})
        self.assertEqual(jpeg["sizeBytes"], len(self.jpeg))
        asset_url = assets_url + "/" + jpeg["id"]
        self.assertEqual(self.guest.get(asset_url).status_code, 404)
        self.assertEqual(self.guest.get(assets_url).status_code, 404)
        key = self.owner.post(self.trip + "/share-link").raise_for_status().json()["key"]
        response = self.guest.get(asset_url, headers={"X-Trip-View-Key": key}).raise_for_status()
        self.assertEqual(response.content, self.jpeg)
        self.assertEqual(response.headers["content-type"], "image/jpeg")
        self.assertIn("no-store", response.headers["cache-control"])
        self.assertEqual(response.headers["x-content-type-options"], "nosniff")
        self.assertEqual(self.owner.get(self.create_trip() + "/attachments/" + jpeg["id"]).status_code, 404)
        self.owner.post(self.trip + "/share-link").raise_for_status()
        self.assertEqual(self.guest.get(asset_url, headers={"X-Trip-View-Key": key}).status_code, 404)
        self.import_workbook({"hotels": []}, []).raise_for_status()
        self.assertEqual(self.owner.get(asset_url).status_code, 404)
        remaining = self.owner.get(assets_url).raise_for_status().json()
        self.assertEqual({item["sheet"] for item in remaining}, {"expenses", "foodPlaces"})

    def test_editor_grant_and_revocation_guard_assets_and_parent_deletion_cascades(self):
        trip = self.import_workbook(self.sheets, [
            attachment("hotels", 8, self.png), attachment("expenses", 6, self.png),
        ]).raise_for_status().json()
        assets_url = self.trip + "/attachments"
        editor = {"Authorization": "Bearer asset-editor"}
        self.assertEqual(self.guest.get(assets_url, headers=editor).status_code, 404)
        grant = {"email": AttachmentIdentity.editor.email}
        self.owner.post(self.trip + "/editors", json=grant).raise_for_status()
        assets = self.guest.get(assets_url, headers=editor).raise_for_status().json()
        self.assertEqual(len(assets), 2)
        receipt = next(item for item in assets if item["sheet"] == "expenses")
        receipt_url = assets_url + "/" + receipt["id"]
        self.assertEqual(self.guest.get(receipt_url, headers=editor).content, self.png)
        self.owner.request("DELETE", self.trip + "/editors", json=grant).raise_for_status()
        self.assertEqual(self.guest.get(receipt_url, headers=editor).status_code, 404)

        revision = self.owner.get(self.trip).raise_for_status().json()["revision"]
        self.owner.request("DELETE", self.trip + "/expenses/" + receipt["expenseId"], json={
            "confirm": True, "expectedRevision": revision,
        }).raise_for_status()
        self.assertEqual(self.owner.get(receipt_url).status_code, 404)
        with PostgresDatabase(self.dsn).connect() as conn:
            conn.execute("DELETE FROM trips WHERE id = %s", (trip["id"],))
            self.assertEqual(conn.execute(
                "SELECT count(*) AS count FROM trip_workbook_attachments",
            ).fetchone()["count"], 0)
        self.assertEqual(self.owner.get(assets_url).status_code, 404)

    def test_downgrade_preserves_saved_attachments_but_permits_an_empty_table(self):
        self.import_workbook(self.sheets, [attachment("hotels", 8, self.png)]).raise_for_status()
        database = PostgresDatabase(self.dsn)
        listing_path = self.trip + "/attachments"
        asset = self.owner.get(listing_path).raise_for_status().json()[0]
        with self.assertRaisesRegex(RaiseException, "discard saved workbook attachments"):
            migrate(database, 13, downgrade_only=True)
        self.assertEqual(status(database), VERSIONS)
        self.assertEqual(self.owner.get(listing_path + "/" + asset["id"]).raise_for_status().content, self.png)

        self.import_workbook({"hotels": []}, []).raise_for_status()
        self.assertEqual(migrate(database, 13, downgrade_only=True), VERSIONS[:13])
        self.assertEqual(migrate(database, VERSIONS[-1]), VERSIONS)
        self.assertEqual(self.owner.get(listing_path).raise_for_status().json(), [])

    def test_manual_checkin_photo_is_private_and_prevents_loss_on_rollback(self):
        database = PostgresDatabase(self.dsn)
        endpoint = self.trip + "/section-entries"
        revision = self.owner.get(self.trip).json()["revision"]
        data = {
            "kind": "check-in", "sectionId": None, "expectedRevision": revision,
            "values": {"name": "Scenic stop", "location": "Da Lat"},
            "photo": {"mimeType": "image/png", "dataBase64": base64.b64encode(self.png).decode("ascii")},
        }
        malformed = {**data, "photo": {**data["photo"], "dataBase64": "AAAA"}}
        self.assertEqual(self.owner.post(endpoint, json=malformed).status_code, 422)
        self.assertEqual(self.owner.get(self.trip).json()["revision"], revision)
        created = self.owner.post(endpoint, json=data)
        self.assertEqual(created.status_code, 201, created.text)
        entry = created.json()["sectionData"]["entries"][0]
        attachments = self.trip + "/attachments"
        image = self.owner.get(attachments).raise_for_status().json()[0]
        self.assertEqual((image["sheet"], image["entryId"]), ("checkIns", entry["id"]))
        asset = attachments + "/" + image["id"]
        self.assertEqual(self.guest.get(asset).status_code, 404)
        key = self.owner.post(self.trip + "/share-link").raise_for_status().json()["key"]
        headers = {"X-Trip-View-Key": key}
        self.assertEqual(self.guest.get(asset, headers=headers).raise_for_status().content, self.png)
        self.assertEqual(self.guest.post(endpoint, headers=headers, json=data).status_code, 401)
        with self.assertRaisesRegex(RaiseException, "discard saved check-in photos"):
            migrate(database, 14, downgrade_only=True)
        self.assertEqual(status(database), VERSIONS)
        now = self.owner.get(self.trip).json()["revision"]
        self.owner.request("DELETE", endpoint + "/" + entry["id"], json={
            "confirm": True, "expectedRevision": now,
        }).raise_for_status()
        self.assertEqual(self.owner.get(asset).status_code, 404)
        self.assertEqual(migrate(database, 14, downgrade_only=True), VERSIONS[:14])
        self.assertEqual(migrate(database, VERSIONS[-1]), VERSIONS)

    def test_invalid_attachment_or_missing_target_rolls_back_all_rows(self):
        before = self.owner.get(self.trip).raise_for_status().json()
        for pictures, code in (
            ([attachment("hotels", 8, b"not an image")], "attachment_invalid"),
            ([attachment("hotels", 8, self.jpeg)], "attachment_invalid"),
            ([attachment("hotels", 9, self.png)], "attachment_target"),
            ([attachment("expenses", 6, self.png)] * 2, "attachment_duplicate_receipt"),
        ):
            with self.subTest(code=code):
                result = self.import_workbook(self.sheets, pictures)
                self.assertEqual(result.status_code, 422, result.text)
                self.assertEqual(result.json()["detail"]["code"], code)
                self.assertEqual(self.owner.get(self.trip).raise_for_status().json(), before)
                self.assertEqual(self.owner.get(self.trip + "/attachments").raise_for_status().json(), [])
