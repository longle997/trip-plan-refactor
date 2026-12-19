from unittest import TestCase

from psycopg.errors import UndefinedTable

from pg_fixture import create_schema
from tripplan.migrate import migrate, require_current, status
from tripplan.repositories.database import PostgresDatabase


class MigrationTests(TestCase):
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
        require_current(db)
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
