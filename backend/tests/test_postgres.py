"""Optional integration test: run only with an explicitly supplied disposable database."""
import os
import unittest
from uuid import UUID
from backend.app.store import TripStore, TripNotFound, RevisionConflict

TEST_DSN = os.environ.get('TRIPPLAN_TEST_DATABASE_URL')
OWNER = UUID('00000000-0000-0000-0000-000000000001')

@unittest.skipUnless(TEST_DSN, 'No disposable PostgreSQL database supplied')
class PostgresTests(unittest.TestCase):
    def test_create_view_rotate_stale_delete(self):
        import psycopg
        store = TripStore(lambda: psycopg.connect(TEST_DSN))
        created = store.create_trip(OWNER, 'Local test', 'parts', '2026-12-30')
        trip_id, key = created['trip']['id'], created['trip']['shareKey']
        try:
            self.assertEqual(store.get_trip(trip_id, None, key)['role'], 'viewer')
            with self.assertRaises(TripNotFound): store.get_trip(trip_id, None, 'invalid')
            rotated = store.rotate_share(trip_id, OWNER, 1)
            with self.assertRaises(TripNotFound): store.get_trip(trip_id, None, key)
            self.assertEqual(store.get_trip(trip_id, None, rotated['trip']['shareKey'])['role'], 'viewer')
            with self.assertRaises(RevisionConflict): store.delete_trip(trip_id, OWNER, 1)
            store.delete_trip(trip_id, OWNER, 2)
            with self.assertRaises(TripNotFound): store.get_trip(trip_id, OWNER)
        finally:
            # Isolated test only: clear the test trip even after an assertion failure.
            with psycopg.connect(TEST_DSN) as connection:
                connection.execute('delete from trip_plan.trips where id = %s', (trip_id,))
