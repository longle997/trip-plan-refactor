from unittest import TestCase

from psycopg.errors import CheckViolation, RaiseException, UndefinedTable

from pg_fixture import create_schema
from tripplan.migrate import VERSIONS, _refuse_data_api_schema, migrate, require_current, status
from tripplan.repositories.database import PostgresDatabase


class _Target:
    def __init__(self, schema, has_data_api):
        self.row = {"schema": schema, "has_data_api": has_data_api}

    def execute(self, _query):
        return self

    def fetchone(self):
        return self.row


class MigrationTests(TestCase):
    def test_every_tripplan_table_has_row_level_security(self):
        with PostgresDatabase(create_schema(self)).connect() as conn:
            unprotected = conn.execute("""
                SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                 WHERE n.nspname = current_schema() AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
            """).fetchall()
        self.assertEqual(unprotected, [], "Enable row-level security in the migration that creates a table.")

    def test_refuses_to_migrate_a_schema_the_data_api_serves(self):
        for schema in (None, "public", "graphql_public"):
            with self.subTest(schema=schema), self.assertRaisesRegex(RuntimeError, "supabase_setup.sql"):
                _refuse_data_api_schema(_Target(schema, True))
        _refuse_data_api_schema(_Target("tripplan_v2", True))
        _refuse_data_api_schema(_Target("public", False))

    def test_clean_upgrade_rollback_and_reapply_preserve_rows_at_version_one(self):
        db = PostgresDatabase(create_schema(self, apply=False))
        self.assertEqual(status(db), ())
        with self.assertRaisesRegex(RuntimeError, "needs migrations"):
            require_current(db)
        self.assertEqual(migrate(db, 1), (1,))
        with db.connect() as conn:
            conn.execute("""
                INSERT INTO trips (id, title, start_date, end_date)
                VALUES ('10000000-0000-0000-0000-000000000001', 'Existing row', '2027-01-01', '2027-01-02')
            """)
        self.assertEqual(migrate(db, 2), (1, 2))
        self.assertEqual(migrate(db, 2), (1, 2))
        self.assertEqual(migrate(db, 3), (1, 2, 3))
        self.assertEqual(migrate(db, 4), (1, 2, 3, 4))
        self.assertEqual(migrate(db, 9), tuple(range(1, 10)))
        self.assertEqual(migrate(db, 10), tuple(range(1, 11)))
        self.assertEqual(migrate(db, 11), tuple(range(1, 12)))
        self.assertEqual(migrate(db, 12), tuple(range(1, 13)))
        self.assertEqual(migrate(db, VERSIONS[-1]), VERSIONS)
        require_current(db)
        with db.connect() as conn:
            self.assertEqual(conn.execute("SELECT itinerary_mode FROM trips").fetchone()["itinerary_mode"], "grouped")
        with db.connect() as conn:
            self.assertIsNone(conn.execute("SELECT owner_id FROM trips").fetchone()["owner_id"])
        self.assertEqual(migrate(db, 2), (1, 2))
        self.assertEqual(migrate(db, 1), (1,))
        self.assertEqual(migrate(db, 2), (1, 2))
        with db.connect() as conn:
            self.assertEqual(conn.execute("SELECT title, revision FROM trips").fetchone(),
                             {"title": "Existing row", "revision": 0})
        self.assertEqual(migrate(db, 0), ())
        with self.assertRaises(UndefinedTable), db.connect() as conn:
            conn.execute("SELECT 1 FROM trips")
        self.assertEqual(migrate(db, 2), (1, 2))
        with db.connect() as conn:
            self.assertEqual(conn.execute("SELECT count(*) AS n FROM trips").fetchone()["n"], 0)

    def test_itinerary_upgrade_backfills_empty_days_and_keeps_legacy_activity(self):
        db = PostgresDatabase(create_schema(self, apply=False))
        migrate(db, 4)
        trip, activity = "10000000-0000-0000-0000-000000000001", "10000000-0000-0000-0000-000000000002"
        with db.connect() as conn:
            conn.execute("INSERT INTO trips (id, title, start_date, end_date) VALUES (%s, 'Legacy', '2027-01-01', '2027-01-02')", (trip,))
            conn.execute("INSERT INTO activities (id, trip_id, day, title, time, location, notes) VALUES (%s, %s, '2027-01-02', 'Visit', '', '', 'Keep me')", (activity, trip))
        migrate(db, 5)
        with db.connect() as conn:
            rows = conn.execute("SELECT d.date, a.notes FROM itinerary_days d LEFT JOIN activities a ON a.day_id = d.id ORDER BY d.position").fetchall()
        self.assertEqual([(row["date"].isoformat(), row["notes"]) for row in rows],
                         [("2027-01-01", None), ("2027-01-02", "Keep me")])
        migrate(db, 4)
        with db.connect() as conn:
            saved = conn.execute("SELECT day, notes FROM activities WHERE id = %s", (activity,)).fetchone()
            self.assertEqual((saved["day"].isoformat(), saved["notes"]), ("2027-01-02", "Keep me"))
        migrate(db, 5)
        with db.connect() as conn:
            conn.execute("UPDATE itinerary_days SET date = NULL WHERE position = 0")
        with self.assertRaisesRegex(RaiseException, "not representable"):
            migrate(db, 4)
        self.assertEqual(status(db), (1, 2, 3, 4, 5))

    def test_trip_dates_migration_preserves_undated_trips_on_failed_rollback(self):
        db = PostgresDatabase(create_schema(self))
        with self.assertRaises(CheckViolation), db.connect() as conn:
            conn.execute("""INSERT INTO trips (id, title, start_date)
                             VALUES ('10000000-0000-0000-0000-000000000006', 'Partial', '2027-01-01')""")
        with db.connect() as conn:
            conn.execute("""INSERT INTO trips (id, title)
                             VALUES ('10000000-0000-0000-0000-000000000006', 'Undated')""")
        with self.assertRaisesRegex(RaiseException, "saved undated trips"):
            migrate(db, 16)
        self.assertEqual(status(db), VERSIONS)
        with db.connect() as conn:
            row = conn.execute("SELECT title, start_date, end_date FROM trips").fetchone()
        self.assertEqual(row, {"title": "Undated", "start_date": None, "end_date": None})

    def test_downgrade_refuses_to_discard_an_explicit_day_part(self):
        db = PostgresDatabase(create_schema(self))
        trip = "10000000-0000-0000-0000-000000000003"
        day = "10000000-0000-0000-0000-000000000004"
        activity = "10000000-0000-0000-0000-000000000005"
        with db.connect() as conn:
            conn.execute("INSERT INTO trips (id, title, start_date, end_date) VALUES (%s, 'Saved', '2027-01-01', '2027-01-01')", (trip,))
            conn.execute("INSERT INTO itinerary_days (id, trip_id, date, position) VALUES (%s, %s, '2027-01-01', 0)", (day, trip))
            conn.execute("INSERT INTO activities (id, trip_id, day_id, title, time, location, notes, day_part) VALUES (%s, %s, %s, 'Visit', '', '', '', 'evening')", (activity, trip, day))
        with self.assertRaisesRegex(RaiseException, "saved day parts"):
            migrate(db, 6)
        with db.connect() as conn:
            self.assertEqual(conn.execute("SELECT day_part FROM activities").fetchone()["day_part"], "evening")
        self.assertEqual(status(db)[-1], VERSIONS[-1])

    def test_downgrade_refuses_to_discard_saved_activity_pins(self):
        db = PostgresDatabase(create_schema(self))
        trip = "10000000-0000-0000-0000-000000000003"
        day = "10000000-0000-0000-0000-000000000004"
        activity = "10000000-0000-0000-0000-000000000005"
        with db.connect() as conn:
            conn.execute("INSERT INTO trips (id, title, start_date, end_date) VALUES (%s, 'Saved', '2027-01-01', '2027-01-01')", (trip,))
            conn.execute("INSERT INTO itinerary_days (id, trip_id, date, position) VALUES (%s, %s, '2027-01-01', 0)", (day, trip))
            conn.execute(
                "INSERT INTO activities (id, trip_id, day_id, title, time, location, notes, lat, lng) "
                "VALUES (%s, %s, %s, 'Visit', '', 'Chợ', '', 11.94, 108.44)",
                (activity, trip, day),
            )
        with self.assertRaisesRegex(RaiseException, "saved activity pins"):
            migrate(db, 18)
        with db.connect() as conn:
            self.assertEqual(conn.execute("SELECT lat, lng FROM activities").fetchone(), {"lat": 11.94, "lng": 108.44})
        self.assertEqual(status(db)[-1], VERSIONS[-1])

    def test_downgrade_refuses_to_discard_expense_columns_or_time_zones(self):
        trip = "10000000-0000-0000-0000-000000000003"
        member = "10000000-0000-0000-0000-000000000004"
        expense = "10000000-0000-0000-0000-000000000005"

        def refuse(message, seed, probe, expected):
            db = PostgresDatabase(create_schema(self))
            with db.connect() as conn:
                seed(conn)
            with self.assertRaisesRegex(RaiseException, message):
                migrate(db, 19)
            with db.connect() as conn:
                self.assertEqual(conn.execute(probe).fetchone(), expected)
            self.assertEqual(status(db)[-1], VERSIONS[-1])

        with self.subTest("expense columns"):
            refuse("saved expense columns", lambda conn: (
                conn.execute("INSERT INTO trips (id, title, start_date, end_date) VALUES (%s, 'Saved', '2027-01-01', '2027-01-01')", (trip,)),
                conn.execute(
                    "INSERT INTO trip_builtin_columns (trip_id, kind, columns) "
                    "VALUES (%s, 'expense', %s::jsonb)",
                    (trip, '[{"id":"c1","label":"X","kind":"text"}]'),
                ),
            ), "SELECT kind FROM trip_builtin_columns", {"kind": "expense"})
        with self.subTest("expense column values"):
            refuse("saved expense column values", lambda conn: (
                conn.execute("INSERT INTO trips (id, title, start_date, end_date) VALUES (%s, 'Saved', '2027-01-01', '2027-01-01')", (trip,)),
                conn.execute("INSERT INTO trip_members (id, trip_id, name) VALUES (%s, %s, 'An')", (member, trip)),
                conn.execute(
                    "INSERT INTO trip_expenses (id, trip_id, title, amount, payer_id, split_mode, values_json) "
                    "VALUES (%s, %s, 'Taxi', 1000, %s, 'all', %s::jsonb)",
                    (expense, trip, member, '{"k":"v"}'),
                ),
            ), "SELECT values_json FROM trip_expenses", {"values_json": {"k": "v"}})
        with self.subTest("time zones"):
            refuse("saved trip time zones", lambda conn: conn.execute(
                "INSERT INTO trips (id, title, start_date, end_date, time_zone) "
                "VALUES (%s, 'Saved', '2027-01-01', '2027-01-01', 'Asia/Ho_Chi_Minh')",
                (trip,),
            ), "SELECT time_zone FROM trips", {"time_zone": "Asia/Ho_Chi_Minh"})

    def test_downgrade_refuses_to_discard_roster_rows(self):
        db = PostgresDatabase(create_schema(self))
        trip = "10000000-0000-0000-0000-000000000003"
        with db.connect() as conn:
            conn.execute("INSERT INTO trips (id, title, start_date, end_date) VALUES (%s, 'Saved', '2027-01-01', '2027-01-01')", (trip,))
            conn.execute("INSERT INTO trip_members (id, trip_id, name) VALUES (%s, %s, 'An')",
                         ("10000000-0000-0000-0000-000000000004", trip))
        with self.assertRaisesRegex(RaiseException, "discard member or navigation data"):
            migrate(db, 8)
        with db.connect() as conn:
            self.assertEqual(conn.execute("SELECT name FROM trip_members").fetchone()["name"], "An")
        self.assertEqual(status(db)[-1], VERSIONS[-1])
