import unittest
import os
from unittest.mock import MagicMock, patch
from uuid import uuid4

from backend.app.membership import InvalidMember, activate_pending, update_membership
from backend.app.store import Forbidden, RevisionConflict, TripStore


class MembershipTests(unittest.TestCase):
    def setUp(self):
        self.owner, self.editor, self.trip = uuid4(), uuid4(), uuid4()
        self.conn = MagicMock()
        self.cur = self.conn.cursor.return_value.__enter__.return_value
        self.row = (self.owner, 'Trip', 'parts', 3)
        self.store = TripStore(lambda: self.conn)
        self.lock = patch.object(TripStore, '_locked_trip', return_value=(self.row, 'owner'))
        self.snapshot = patch.object(TripStore, '_snapshot', return_value={'trip': {'revision': 4}, 'role': 'owner'})
        self.poll_sync = patch('backend.app.polls.sync_incomplete')
        self.locked = self.lock.start()
        self.snapped = self.snapshot.start()
        self.synced = self.poll_sync.start()
        self.addCleanup(self.lock.stop)
        self.addCleanup(self.snapshot.stop)
        self.addCleanup(self.poll_sync.stop)

    def update(self, email=' Editor@Example.com ', remove=False, revision=3):
        return update_membership(self.store, self.trip, self.owner, revision, email, remove)

    def test_owner_can_grant_verified_user_and_claim_revision(self):
        self.cur.fetchall.return_value = [(self.editor, True)]
        self.cur.fetchone.return_value = (4,)
        result = self.update()
        self.assertEqual(result['trip']['revision'], 4)
        self.locked.assert_called_once_with(self.cur, self.trip, self.owner, write=True)
        calls = self.cur.execute.call_args_list
        self.assertTrue(any('insert into trip_plan.trip_editors' in c.args[0].lower() and c.args[1] == (self.trip, self.editor) for c in calls))
        self.assertTrue(any('claim_trip_revision' in c.args[0] for c in calls))
        self.synced.assert_called_once_with(self.cur, self.trip)
        self.snapped.assert_called_once_with(self.cur, self.trip, (self.owner, 'Trip', 'parts', 4), 'owner', self.owner)

    def test_verified_editor_is_added_to_trip_people_in_same_transaction(self):
        self.cur.fetchall.return_value = [(self.editor, True)]
        self.cur.fetchone.return_value = (4,)
        self.update()
        queries = [call.args[0].lower() for call in self.cur.execute.call_args_list]
        self.assertTrue(any('insert into trip_plan.people' in query and 'display_name' in query for query in queries))

    def test_pending_activation_adds_editor_to_trip_people(self):
        self.cur.fetchone.side_effect = [(self.owner, 3), ('editor@example.com',)]
        self.assertTrue(activate_pending(lambda: self.conn, self.trip, self.editor))
        queries = [call.args[0].lower() for call in self.cur.execute.call_args_list]
        self.assertTrue(any('insert into trip_plan.people' in query and 'display_name' in query for query in queries))

    def test_unknown_or_unconfirmed_user_becomes_pending(self):
        for rows in ([], [(self.editor, False)]):
            with self.subTest(rows=rows):
                self.cur.reset_mock()
                self.cur.fetchall.return_value = rows
                self.cur.fetchone.return_value = (4,)
                self.update()
                calls = self.cur.execute.call_args_list
                self.assertTrue(any('insert into trip_plan.pending_editors' in c.args[0].lower() and c.args[1] == (self.trip, 'editor@example.com') for c in calls))
                self.assertFalse(any('insert into trip_plan.trip_editors' in c.args[0].lower() for c in calls))

    def test_remove_deletes_pending_member_and_vote(self):
        self.cur.fetchall.return_value = [(self.editor, True)]
        self.cur.fetchone.return_value = (4,)
        self.update(remove=True)
        queries = [c.args[0].lower() for c in self.cur.execute.call_args_list]
        self.assertTrue(any('delete from trip_plan.pending_editors' in q for q in queries))
        self.assertTrue(any('delete from trip_plan.trip_editors' in q for q in queries))
        self.assertTrue(any('delete from trip_plan.hotel_votes' in q for q in queries))

    def test_unauthorized_and_stale_rejected(self):
        self.locked.return_value = (self.row, 'editor')
        with self.assertRaises(Forbidden): self.update()
        self.assertFalse(self.cur.execute.called)
        self.locked.return_value = (self.row, 'owner')
        with self.assertRaises(RevisionConflict): self.update(revision=2)
        self.assertFalse(self.cur.execute.called)

    def test_duplicate_or_owner_identity_rejected(self):
        self.cur.fetchall.return_value = [(self.editor, True), (uuid4(), True)]
        with self.assertRaises(InvalidMember): self.update()
        self.cur.fetchall.return_value = [(self.owner, True)]
        with self.assertRaises(InvalidMember): self.update()
        with self.assertRaises(InvalidMember): self.update(email='')

    def test_activation_uses_confirmed_database_identity_not_claimed_email(self):
        self.cur.fetchone.side_effect = [(self.owner, 3), ('editor@example.com',)]
        self.assertTrue(activate_pending(lambda: self.conn, self.trip, self.editor))
        calls = self.cur.execute.call_args_list
        self.assertIn('FOR UPDATE', calls[0].args[0])
        self.assertIn('u.email_confirmed_at IS NOT NULL', calls[1].args[0])
        self.assertEqual(calls[1].args[1], (self.trip, self.editor))
        self.assertTrue(any('insert into trip_plan.trip_editors' in c.args[0].lower() for c in calls))
        self.assertTrue(any('claim_trip_revision' in c.args[0] for c in calls))
        self.synced.assert_called_once_with(self.cur, self.trip)

    def test_activation_without_confirmed_match_does_not_grant_or_advance(self):
        self.cur.fetchone.side_effect = [(self.owner, 3), None]
        self.assertFalse(activate_pending(lambda: self.conn, self.trip, self.editor))
        self.assertEqual(self.cur.execute.call_count, 2)

@unittest.skipUnless(os.environ.get('TRIPPLAN_TEST_DATABASE_URL'), 'Requires explicit disposable PostgreSQL URL')
class MembershipPostgresTests(unittest.TestCase):
    def setUp(self):
        import psycopg
        self.connect = lambda: psycopg.connect(os.environ['TRIPPLAN_TEST_DATABASE_URL'])
        self.owner, self.editor = uuid4(), uuid4()
        self.email = f'{self.editor}@example.test'
        with self.connect() as conn:
            conn.execute("INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES (%s,%s,now(),%s::jsonb)", (self.owner, f'{self.owner}@example.test', '{"display_name":"Owner"}'))
            conn.execute("INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES (%s,%s,%s::jsonb)", (self.editor, self.email, '{"display_name":"Editor"}'))
        self.store = TripStore(self.connect)
        self.trip = self.store.create_trip(self.owner, 'Test', 'parts')['trip']
        self.trip_id = self.trip['id']

    def tearDown(self):
        with self.connect() as conn:
            conn.execute('DELETE FROM trip_plan.trips WHERE id=%s', (self.trip_id,))
            conn.execute('DELETE FROM auth.users WHERE id=ANY(%s)', ([self.owner, self.editor],))

    def test_pending_link_preserves_guest_and_never_restores_deleted_person(self):
        person = uuid4()
        with self.connect() as conn:
            conn.execute("INSERT INTO trip_plan.people(id,trip_id,position,name) VALUES (%s,%s,0,'Guest')", (person, self.trip_id))
        pending = update_membership(self.store, self.trip_id, self.owner, self.trip['revision'], self.email, person_id=person)['trip']
        self.assertEqual(len(pending['people']), 1)
        with self.connect() as conn:
            conn.execute('DELETE FROM trip_plan.people WHERE id=%s', (person,))
            conn.execute('UPDATE auth.users SET email_confirmed_at=now() WHERE id=%s', (self.editor,))
        self.assertTrue(activate_pending(self.connect, self.trip_id, self.editor))
        current = self.store.get_trip(self.trip_id, self.owner, None)['trip']
        self.assertEqual(current['people'], [])

    def test_verified_editor_is_created_once_and_revoke_allows_relink(self):
        with self.connect() as conn:
            conn.execute('UPDATE auth.users SET email_confirmed_at=now() WHERE id=%s', (self.editor,))
        result = update_membership(self.store, self.trip_id, self.owner, self.trip['revision'], self.email)['trip']
        self.assertEqual([p['name'] for p in result['people']], ['Editor'])
        repeated = update_membership(self.store, self.trip_id, self.owner, result['revision'], self.email)['trip']
        self.assertEqual(len(repeated['people']), 1)
        removed = update_membership(self.store, self.trip_id, self.owner, repeated['revision'], self.email, True)['trip']
        other_email = f'{uuid4()}@example.test'
        relinked = update_membership(self.store, self.trip_id, self.owner, removed['revision'], other_email, person_id=removed['people'][0]['id'])['trip']
        self.assertEqual(len(relinked['people']), 1)

if __name__ == '__main__': unittest.main()
