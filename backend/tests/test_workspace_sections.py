from unittest import TestCase
from uuid import uuid4

from fastapi.testclient import TestClient
from psycopg.errors import RaiseException

from identity_fixture import FixtureIdentity, OWNER_HEADER
from pg_fixture import create_schema
from tripplan.main import create_app
from tripplan.migrate import VERSIONS, migrate, status
from tripplan.repositories.database import PostgresDatabase


class WorkspaceSectionTests(TestCase):
    def setUp(self):
        self.dsn = create_schema(self)
        self.owner = self.enterContext(TestClient(
            create_app(self.dsn, identity=FixtureIdentity()),
            base_url="http://localhost", client=("127.0.0.1", 0), headers=OWNER_HEADER,
        ))
        trip = self.owner.post("/api/trips", json={
            "title": "Đà Lạt", "startDate": "2027-02-12", "endDate": "2027-02-15",
        }).raise_for_status().json()
        self.path = "/api/trips/" + trip["id"]

    def snapshot(self):
        return self.owner.get(self.path).raise_for_status().json()

    def row(self, kind, values, *, section=None, revision=None, entry=None):
        endpoint = self.path + "/section-entries"
        payload = {
            "kind": kind, "sectionId": section, "values": values,
            "expectedRevision": self.snapshot()["revision"] if revision is None else revision,
        }
        return self.owner.post(endpoint, json=payload) if entry is None else self.owner.put(
            endpoint + "/" + entry, json=payload
        )

    def custom(self, title, columns, *, confirmed=None, section=None):
        endpoint = self.path + "/custom-sections"
        payload = {
            "title": title, "columns": columns, "confirmRemovedIds": confirmed or [],
            "expectedRevision": self.snapshot()["revision"],
        }
        return self.owner.post(endpoint, json=payload) if section is None else self.owner.put(
            endpoint + "/" + section, json=payload
        )

    def test_manual_photos_attach_to_supported_entries(self):
        from base64 import b64encode
        from io import BytesIO

        from PIL import Image

        with BytesIO() as buffer:
            with Image.new("RGB", (8, 8), "blue") as picture:
                picture.save(buffer, format="WEBP")
            encoded = b64encode(buffer.getvalue()).decode("ascii")
        upload = {"mimeType": "image/webp", "dataBase64": encoded}
        route = self.path + "/section-entries"
        initial = self.snapshot()
        for kind, values in (("lodging", {"name": "Nhà Mây", "location": "Đà Lạt"}),
                             ("food", {"name": "Bánh căn", "eaten": "no"})):
            with self.subTest(kind=kind):
                saved = self.owner.post(route, json={
                    "kind": kind, "sectionId": None, "values": values, "photo": upload, "expectedRevision": self.snapshot()["revision"],
                })
                self.assertEqual(saved.status_code, 201, saved.text[:450])
                entry = saved.json()["sectionData"]["entries"][-1]
                self.assertNotIn("photo", entry)
                attachments = self.owner.get(self.path + "/attachments").json()
                first = next(a for a in attachments if a["entryId"] == entry["id"])
                self.assertEqual(first["mimeType"], "image/png")
                self.assertEqual(first["sheet"], "hotels" if kind == "lodging" else "foodPlaces")
                stale = self.owner.put(route + "/" + entry["id"], json={
                    "kind": kind, "sectionId": None, "values": values, "photo": upload, "expectedRevision": initial["revision"],
                })
                self.assertEqual(stale.status_code, 409)
                self.assertEqual(self.owner.get(self.path + "/attachments").json(), attachments)
                self.owner.put(route + "/" + entry["id"], json={
                    "kind": kind, "sectionId": None, "values": values, "photo": upload, "expectedRevision": self.snapshot()["revision"],
                }).raise_for_status()
                updated = self.owner.get(self.path + "/attachments").json()
                self.assertIn(first, updated)
                self.assertEqual(len([item for item in updated if item["entryId"] == entry["id"]]), 2)
        state = self.snapshot()
        unsupported = self.owner.post(route, json={
            "kind": "rental", "sectionId": None, "values": {"name": "Xe máy"}, "photo": upload, "expectedRevision": state["revision"],
        })
        self.assertEqual(unsupported.status_code, 422)
        self.assertNotIn(encoded, unsupported.text)
        self.assertEqual(self.snapshot(), state)

    def test_default_sections_and_built_in_crud_with_persistence(self):
        blank = self.snapshot()
        self.assertEqual(blank["sectionData"], {"entries": [], "customSections": [], "builtinColumns": {}})
        self.assertEqual([s["id"] for s in blank["sections"]],
                         ["itinerary", "members", "expenses", "lodging", "transport", "favorites", "polls"])
        samples = {
            "lodging": {"name": "Nhà Thông", "location": "Đà Lạt", "phone": "0900000001"},
            "ride": {"mode": "car", "start": "06:45", "pickup": "Bến xe", "date": "2027-02-12"},
            "rental": {"name": "Xe máy", "pickupDate": "2027-02-12", "returnDate": "2027-02-15"},
            "check-in": {"name": "Vườn hoa", "fee": "0"},
            "food": {"name": "Bánh căn", "opens": "06:00", "closes": "12:00", "price": "45000", "eaten": "yes"},
        }
        for kind, values in samples.items():
            with self.subTest(kind=kind):
                created = self.row(kind, values)
                self.assertEqual(created.status_code, 201, created.text)
                last = created.json()["sectionData"]["entries"][-1]
                self.assertEqual(last["kind"], kind)
                self.assertIsNone(last["sectionId"])
                self.assertEqual({key: last["values"][key] for key in values}, values)
        before = self.snapshot()
        entry = before["sectionData"]["entries"][0]["id"]
        edited = self.row("lodging", {"name": "Nhà Mây", "location": "Đà Lạt"}, entry=entry)
        self.assertEqual(edited.status_code, 200, edited.text)
        self.assertEqual(edited.json()["revision"], before["revision"] + 1)
        self.assertEqual(edited.json()["sectionData"]["entries"][0]["values"]["name"], "Nhà Mây")
        path = self.path + "/section-entries/" + entry
        rev = edited.json()["revision"]
        self.assertEqual(self.owner.request("DELETE", path, json={"expectedRevision": rev}).status_code, 422)
        deleted = self.owner.request("DELETE", path, json={"expectedRevision": rev, "confirm": True})
        self.assertEqual(deleted.status_code, 200, deleted.text)
        self.assertEqual([r["kind"] for r in deleted.json()["sectionData"]["entries"]], list(samples)[1:])
        with TestClient(create_app(self.dsn, identity=FixtureIdentity()), base_url="http://localhost",
                        client=("127.0.0.1", 0), headers=OWNER_HEADER) as reopened:
            self.assertEqual(reopened.get(self.path).json(), deleted.json())

    def test_field_validation_no_unknown_values_or_stale_revisions(self):
        before = self.snapshot()
        invalid = [
            ("lodging", {"name": "A"}), ("lodging", {"name": "A", "location": "B", "phone": "x" * 41}),
            ("ride", {"name": "A", "mode": "plane", "start": "25:00", "pickup": "B"}),
            ("ride", {"name": "A", "mode": "bus", "start": "05:00", "pickup": "B"}),
            ("ride", {"name": "A", "mode": "car", "start": "05:00", "pickup": "B", "date": "2027-02-30"}),
            ("ride", {"mode": "plane", "start": "08:00", "pickup": "Terminal",
                      "date": "2027-02-15", "arrivalDate": "2027-02-14"}),
            ("rental", {"name": "A", "pickupDate": "2027-02-15", "returnDate": "2027-02-14"}),
            ("check-in", {"name": "A", "fee": "0.5"}), ("check-in", {"name": "A", "fee": "-1"}),
            ("food", {"name": "A", "opens": "06:00"}), ("food", {"name": "A", "eaten": "true"}),
            ("food", {"name": "A", "phone": "should be rejected"}),
            ("check-in", {"name": "\u0000"}), ("check-in", {"name": "A", "fee": 10}),
        ]
        for kind, values in invalid:
            with self.subTest(kind=kind, values=values):
                self.assertEqual(self.row(kind, values).status_code, 422)
        self.assertEqual(self.snapshot(), before)
        self.row("food", {"name": "Test", "eaten": "no"}).raise_for_status()
        self.assertEqual(self.row("food", {"name": "Stale"}, revision=before["revision"]).status_code, 409)
        same = self.snapshot()
        row_id = same["sectionData"]["entries"][0]["id"]
        self.assertEqual(self.row("rental", {"name": "Cannot recategorize"}, entry=row_id).status_code, 422)
        self.assertEqual(self.snapshot(), same)

    def test_viewer_contacts_redacted_and_cannot_mutate(self):
        row = self.row("lodging", {"name": "Notes", "location": "Stay", "phone": "0900000001"}).json()
        share = self.owner.post(self.path + "/share-link").raise_for_status().json()["key"]
        with TestClient(self.owner.app, base_url="http://localhost", client=("127.0.0.1", 0)) as viewer:
            header = {"X-Trip-View-Key": share}
            reply = viewer.get(self.path, headers=header).raise_for_status()
            self.assertNotIn("0900000001", reply.text)
            self.assertEqual(reply.json()["sectionData"]["entries"][0]["values"]["phone"], "")
            blocked = viewer.post(self.path + "/section-entries", json={
                "kind": "food", "sectionId": None, "values": {"name": "Bánh căn"},
                "expectedRevision": row["revision"],
            }, headers=header)
            self.assertEqual(blocked.status_code, 401)
        self.assertEqual(self.snapshot(), row)

    def test_custom_column_lifecycle_keeps_values_and_requires_exact_confirmation(self):
        time_id, select_id = str(uuid4()), str(uuid4())
        columns = [
            {"id": time_id, "label": "Giờ", "kind": "time", "options": []},
            {"id": select_id, "label": "Loại", "kind": "select", "options": ["Tới", "Về"]},
        ]
        created = self.custom("Đồ cần mang", columns)
        self.assertEqual(created.status_code, 201, created.text)
        section_id = created.json()["sectionData"]["customSections"][0]["id"]
        self.assertEqual(created.json()["sections"][-2:], [
            {"id": section_id, "visible": True}, {"id": "polls", "visible": True},
        ])
        for wrong_values in ({time_id: "29:10"}, {select_id: "Khác"}, {str(uuid4()): "Unknown"}):
            self.assertEqual(self.row("custom", {"name": "Mũ", **wrong_values}, section=section_id).status_code, 422)
        self.row("custom", {"name": "Mũ", time_id: "09:10", select_id: "Về"}, section=section_id).raise_for_status()
        renamed = self.custom("Chuẩn bị", [{**columns[0], "label": "Giờ chuẩn bị"}, columns[1]], section=section_id)
        self.assertEqual(renamed.status_code, 200, renamed.text)
        self.assertEqual(renamed.json()["sectionData"]["entries"][0]["values"][time_id], "09:10")
        self.assertEqual(self.custom("Chuẩn bị", [columns[0]], section=section_id).status_code, 422)
        self.assertEqual(self.custom("Chuẩn bị", [{**columns[0], "kind": "text"}, columns[1]], section=section_id).status_code, 422)
        self.assertEqual(self.custom("Chuẩn bị", [columns[0], {**columns[1], "options": ["Tới"]}],
                                     section=section_id).status_code, 422)
        success = self.custom("Chuẩn bị", [columns[0]], confirmed=[select_id], section=section_id)
        self.assertEqual(success.status_code, 200, success.text)
        self.assertEqual(success.json()["sectionData"]["entries"][0]["values"], {"name": "Mũ", time_id: "09:10"})
        self.assertNotIn(select_id, success.json()["sectionData"]["entries"][0]["values"])

    def test_legacy_navigation_preserves_custom_and_new_builtin_visibility(self):
        added = self.custom("Việc cần làm", []).raise_for_status().json()
        section_id = added["sectionData"]["customSections"][0]["id"]
        self.row("custom", {"name": "Mang áo"}, section=section_id).raise_for_status()
        before = self.snapshot()
        preferred = [{**section, "visible": section["id"] not in (section_id, "lodging")}
                     for section in reversed(before["sections"])]
        updated = self.owner.put(self.path + "/sections", json={
            "sections": preferred, "expectedRevision": before["revision"],
        }).raise_for_status().json()
        self.assertEqual(updated["sections"], preferred)
        saved = self.owner.put(self.path + "/sections", json={
            "sections": [{"id":"members","visible":False}, {"id":"itinerary","visible":True}],
            "expectedRevision": updated["revision"],
        }).raise_for_status().json()
        self.assertEqual({s["id"]:s["visible"] for s in saved["sections"]}, {
            "itinerary":True,"members":False,"lodging":False,"transport":True,"favorites":True,"expenses":True,"polls":True,
            section_id:False,
        })
        self.assertEqual(saved["sectionData"], before["sectionData"])
        self.assertEqual(self.owner.put(self.path + "/sections", json={
            "sections": [{**s,"visible":False} for s in saved["sections"]],
            "expectedRevision": saved["revision"],
        }).status_code, 422)

    def test_migration_rollback_refuses_discarding_workspace_content(self):
        self.custom("Giữ nguyên", []).raise_for_status()
        with self.assertRaisesRegex(RaiseException, "saved workspace"):
            migrate(PostgresDatabase(self.dsn), 9)
        self.assertEqual(status(PostgresDatabase(self.dsn))[-1], VERSIONS[-1])
        self.assertEqual(self.snapshot()["sectionData"]["customSections"][0]["title"], "Giữ nguyên")

    def test_builtin_column_changes_preserve_base_and_other_table_values(self):
        repeated_id, select_id = str(uuid4()), str(uuid4())
        duration = {"id": repeated_id, "label": "Thời gian", "kind": "time", "options": []}
        policy = {"id": select_id, "label": "Điều khoản", "kind": "select", "options": ["Đặt", "Hủy"]}

        def update(kind, columns, confirmed=(), revision=None):
            return self.owner.put(self.path + "/section-columns/" + kind, json={
                "columns": columns, "confirmRemovedIds": confirmed,
                "expectedRevision": self.snapshot()["revision"] if revision is None else revision,
            })

        self.assertEqual(update("food", [duration]).status_code, 422)
        self.assertEqual(update("lodging", [duration, policy]).status_code, 200)
        update("ride", [duration]).raise_for_status()
        update("rental", [duration]).raise_for_status()
        saved = self.snapshot()
        self.assertEqual(saved["sectionData"]["builtinColumns"], {
            "lodging": [duration, policy], "ride": [duration], "rental": [duration],
        })
        self.assertEqual(self.row("lodging", {
            "name": "Nhà Thông", "location": "Làng", repeated_id: "30:10"
        }).status_code, 422)
        self.assertEqual(self.row("ride", {
            "mode": "car", "start": "09:00", "pickup": "Bến", select_id: "Đặt"
        }).status_code, 422)
        self.assertEqual(self.row("lodging", {
            "name": "Nhà Thông", "location": "Làng", repeated_id.replace("-", ""): "07:00"
        }).status_code, 422)
        self.assertEqual(self.row("lodging", {
            "name": "Nhà Thông", "location": "Làng", "arbitrary": "x"
        }).status_code, 422)
        self.row("lodging", {
            "name": "Nhà Thông", "location": "Làng", "phone": "0900000000",
            repeated_id: "07:00", select_id: "Đặt",
        }).raise_for_status()
        self.row("ride", {"mode": "car", "start": "09:00", "pickup": "Bến", repeated_id: "08:15"}).raise_for_status()
        self.row("rental", {"name": "Xe thuê", repeated_id: "06:10"}).raise_for_status()
        self.assertEqual(update("lodging", [duration, policy], revision=saved["revision"]).status_code, 409)
        self.assertEqual(update("lodging", [duration, {**policy, "options": ["Hủy"]}]).status_code, 422)
        self.assertEqual(update("lodging", [{**duration, "kind": "text"}, policy]).status_code, 422)
        self.assertEqual(update("lodging", [duration]).status_code, 422)
        self.assertEqual(update("lodging", [duration], [select_id, select_id]).status_code, 422)
        self.assertEqual(update("lodging", [duration], [str(uuid4())]).status_code, 422)
        another = self.owner.post("/api/trips", json={
            "title": "Separate trip", "startDate": "2027-02-12", "endDate": "2027-02-15",
        }).raise_for_status().json()
        other_path = "/api/trips/" + another["id"]
        other_updated = self.owner.put(other_path + "/section-columns/lodging", json={
            "columns": [duration], "confirmRemovedIds": [],
            "expectedRevision": another["revision"],
        }).raise_for_status().json()
        other_saved = self.owner.post(other_path + "/section-entries", json={
            "kind": "lodging", "sectionId": None,
            "values": {"name": "Nhà Riêng", "location": "Chợ", repeated_id: "11:00"},
            "expectedRevision": other_updated["revision"],
        }).raise_for_status().json()
        renamed = update("lodging", [{**duration, "label": "Giờ đón"}, policy]).raise_for_status().json()
        self.assertEqual(renamed["sectionData"]["entries"][0]["values"][repeated_id], "07:00")
        replaced = update("lodging", [policy], [repeated_id]).raise_for_status().json()
        self.assertEqual(self.owner.get(other_path).raise_for_status().json(), other_saved)
        self.assertEqual(replaced["sectionData"]["entries"][0]["values"], {
            "name": "Nhà Thông", "location": "Làng", "phone": "0900000000", select_id: "Đặt",
        })
        self.assertEqual(replaced["sectionData"]["entries"][1]["values"][repeated_id], "08:15")
        self.assertEqual(replaced["sectionData"]["entries"][2]["values"][repeated_id], "06:10")
        self.assertEqual(self.snapshot()["sectionData"], replaced["sectionData"])

    def test_maximum_ride_columns_and_original_name_boundaries(self):
        columns = [{"id": str(uuid4()), "label": f"Column {i}", "kind": "text"} for i in range(12)]
        self.owner.put(self.path + "/section-columns/ride", json={
            "columns": columns, "confirmRemovedIds": [],
            "expectedRevision": self.snapshot()["revision"],
        }).raise_for_status()
        required_and_optional = {
            "name": "", "mode": "car", "start": "09:00", "arrival": "",
            "pickup": "Bến", "phone": "", "date": "", "arrivalDate": "",
        }
        dynamic_values = {column["id"]: "saved" for column in columns}
        saved = self.row("ride", {**required_and_optional, **dynamic_values}).raise_for_status().json()
        self.assertEqual(saved["sectionData"]["entries"][-1]["values"], {**required_and_optional, **dynamic_values})
        self.row("check-in", {"name": "Đ" * 160}).raise_for_status()
        self.assertEqual(self.row("check-in", {"name": "Đ" * 161}).status_code, 422)
        section = self.custom("Việc cần làm", []).raise_for_status().json()["sectionData"]["customSections"][0]["id"]
        self.row("custom", {"name": "A" * 120}, section=section).raise_for_status()
        self.assertEqual(self.row("custom", {"name": "A" * 121}, section=section).status_code, 422)

    def test_lodging_pins_round_trip_and_other_locations_cannot_store_them(self):
        saved = self.row("lodging", {
            "name": "Nhà Mây", "location": "Đà Lạt", "lat": "11.94", "lng": "108.44",
        }).raise_for_status().json()["sectionData"]["entries"][-1]["values"]
        self.assertEqual(saved["lat"], "11.94")
        self.assertEqual(saved["lng"], "108.44")
        self.assertEqual(self.row("lodging", {"name": "Stay", "location": "Đà Lạt", "lat": "11.94"}).status_code, 422)
        food = self.row("food", {"name": "Bánh căn", "location": "Chợ", "lat": "11.94", "lng": "108.44"})
        self.assertEqual(food.status_code, 422)
        label_only = self.row("lodging", {"name": "Không ghim", "location": "Đà Lạt"}).raise_for_status().json()
        self.assertNotIn("lat", label_only["sectionData"]["entries"][-1]["values"])

    def test_multiple_photos_and_editor_delete_with_revision(self):
        from base64 import b64encode
        from io import BytesIO

        from PIL import Image

        def upload(colour):
            buffer = BytesIO()
            with Image.new("RGB", (8, 8), colour) as picture:
                picture.save(buffer, format="PNG")
            return {"mimeType": "image/png", "dataBase64": b64encode(buffer.getvalue()).decode("ascii")}

        created = self.owner.post(self.path + "/section-entries", json={
            "kind": "lodging", "sectionId": None,
            "values": {"name": "Nhà Mây", "location": "Đà Lạt"},
            "photos": [upload("red"), upload("blue")],
            "expectedRevision": self.snapshot()["revision"],
        })
        self.assertEqual(created.status_code, 201, created.text[:450])
        entry = created.json()["sectionData"]["entries"][-1]
        listing = [item for item in self.owner.get(self.path + "/attachments").json() if item["entryId"] == entry["id"]]
        self.assertEqual(len(listing), 2)
        share = self.owner.post(self.path + "/share-link").raise_for_status().json()["key"]
        target = self.path + "/attachments/" + listing[0]["id"]
        with TestClient(self.owner.app, base_url="http://localhost", client=("127.0.0.1", 0)) as viewer:
            blocked = viewer.request("DELETE", target, headers={"X-Trip-View-Key": share}, json={
                "expectedRevision": created.json()["revision"], "confirm": True,
            })
            self.assertEqual(blocked.status_code, 403)
        stale = self.owner.request("DELETE", target, json={"expectedRevision": 0, "confirm": True})
        self.assertEqual(stale.status_code, 409)
        removed = self.owner.request("DELETE", target, json={
            "expectedRevision": self.snapshot()["revision"], "confirm": True,
        })
        self.assertEqual(removed.status_code, 204)
        remaining = [item for item in self.owner.get(self.path + "/attachments").json() if item["entryId"] == entry["id"]]
        self.assertEqual(len(remaining), 1)
        self.assertEqual(remaining[0]["id"], listing[1]["id"])
