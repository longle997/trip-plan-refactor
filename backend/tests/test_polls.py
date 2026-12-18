import unittest
from uuid import uuid4
from backend.app.polls import validate_poll_input, completion

class PollRulesTests(unittest.TestCase):
    def test_validation_rejects_bad_options_and_categories(self):
        a, b = str(uuid4()), str(uuid4())
        valid = {'title': 'Dinner', 'category': 'activity', 'options': [{'id': a, 'name': 'Phở'}, {'id': b, 'name': 'Bún'}]}
        self.assertEqual(validate_poll_input(valid)['title'], 'Dinner')
        for changes in ({'category': 'unknown'}, {'title': ' '}, {'options': []}, {'options': [{'id': a, 'name': 'Same'}, {'id': b, 'name': ' same '}]}, {'options': [{'id': a, 'name': 'A'}, {'id': a, 'name': 'B'}]}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                validate_poll_input({**valid, **changes})
    def test_completion_requires_nonempty_eligible_members(self):
        self.assertFalse(completion(0, 0))
        self.assertFalse(completion(2, 1))
        self.assertTrue(completion(2, 2))


class PollApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        import httpx
        from backend.app.main import app, current_user
        from unittest.mock import patch
        self.app, self.current_user = app, current_user
        self.app.state.store = object()
        self.app.dependency_overrides[current_user] = lambda: None
        self.patch = patch('backend.app.polls.mutate', return_value={'trip': {'polls': []}, 'role': 'viewer'})
        self.mutate = self.patch.start()
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test')
        self.trip, self.poll, self.member, self.option = (str(uuid4()) for _ in range(4))
    async def asyncTearDown(self):
        await self.client.aclose()
        self.patch.stop()
        self.app.dependency_overrides.clear()
        del self.app.state.store
    async def test_anonymous_cannot_vote_even_with_share_key(self):
        path=f'/trips/{self.trip}/polls/{self.poll}/ballots'
        result=await self.client.post(path, headers={'X-Trip-View-Key':'sample-key'}, json={'optionId':self.option})
        self.assertEqual(result.status_code, 401)
        self.mutate.assert_not_called()

    async def test_cannot_submit_another_member_identity(self):
        self.app.dependency_overrides[self.current_user] = lambda: uuid4()
        path=f'/trips/{self.trip}/polls/{self.poll}/ballots'
        result=await self.client.post(path, json={'memberId': self.member, 'optionId':self.option})
        self.assertEqual(result.status_code, 400)
        self.mutate.assert_not_called()

    async def test_editor_operations_require_revision_and_patch_is_allowed_by_cors(self):
        self.app.dependency_overrides[self.current_user] = lambda: uuid4()
        path=f'/trips/{self.trip}/polls/{self.poll}'
        self.assertEqual((await self.client.patch(path,json={})).status_code,428)
        result=await self.client.options(path,headers={'Origin':'http://localhost:5173','Access-Control-Request-Method':'PATCH'})
        self.assertEqual(result.status_code,200)

import os
from copy import deepcopy

@unittest.skipUnless(os.environ.get('TRIPPLAN_TEST_DATABASE_URL'), 'Requires explicit disposable PostgreSQL URL')
class PollPostgresTests(unittest.TestCase):
    def setUp(self):
        import psycopg
        from backend.app.store import TripStore
        self.psycopg = psycopg
        self.url = os.environ['TRIPPLAN_TEST_DATABASE_URL']
        self.owner, self.editor, self.other = uuid4(), uuid4(), uuid4()
        with psycopg.connect(self.url) as db:
            for user in (self.owner, self.editor, self.other):
                db.execute("INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES (%s,%s,now(),%s::jsonb)", (user, f'{user}@example.test', '{"display_name":"Same Name"}'))
        self.store = TripStore(lambda: psycopg.connect(self.url), lambda trip, asset: f'/trips/{trip}/assets/{asset}')
        self.created = self.store.create_trip(self.owner, 'Test', 'parts')
        self.trip = self.created['trip']
        self.key = self.trip['shareKey']

    def tearDown(self):
        with self.psycopg.connect(self.url) as db:
            db.execute('DELETE FROM trip_plan.trips WHERE id=%s', (self.trip['id'],))
            db.execute('DELETE FROM auth.users WHERE id=ANY(%s)', ([self.owner, self.editor, self.other],))

    def test_voting_permissions_membership_and_completed_snapshot(self):
        from backend.app.polls import mutate
        from backend.app.membership import update_membership
        from backend.app.store import RevisionConflict, TripNotFound, Forbidden
        trip_id = self.trip['id']
        self.trip = update_membership(self.store, trip_id, self.owner, self.trip['revision'], f'{self.editor}@example.test')['trip']
        options = [{'id': str(uuid4()), 'name': n} for n in ['A', 'B']]
        self.trip = mutate(self.store, 'create', trip_id, self.owner, self.trip['revision'], body={'title':'Choose', 'category':'activity', 'options':options})['trip']
        poll = self.trip['polls'][0]
        self.assertCountEqual([m['id'] for m in poll['members']], [str(self.owner), str(self.editor)])
        guest = self.store.get_trip(trip_id, None, self.key)
        self.assertTrue(all('email' not in m for m in guest['trip']['polls'][0]['members']))
        with self.assertRaises((Forbidden, TripNotFound)):
            mutate(self.store, 'vote', trip_id, None, poll_id=poll['id'], body={'optionId':options[0]['id']}, view_key=self.key)
        with self.assertRaises((Forbidden, TripNotFound)):
            mutate(self.store, 'vote', trip_id, self.other, poll_id=poll['id'], body={'optionId':options[0]['id']}, view_key=self.key)
        with self.psycopg.connect(self.url) as db:
            db.execute('INSERT INTO trip_plan.global_admins(user_id) VALUES (%s)', (self.other,))
        admin_view = self.store.get_trip(trip_id, self.other)
        self.assertTrue(all('email' not in m for m in admin_view['trip']['polls'][0]['members']))
        with self.assertRaises(Forbidden):
            mutate(self.store, 'vote', trip_id, self.other, poll_id=poll['id'], body={'optionId':options[0]['id']})
        with self.assertRaises(ValueError):
            mutate(self.store, 'vote', trip_id, self.editor, poll_id=poll['id'], body={'memberId':str(self.owner),'optionId':options[0]['id']})
        self.trip = mutate(self.store, 'vote', trip_id, self.owner, poll_id=poll['id'], body={'optionId':options[0]['id']})['trip']
        with self.assertRaises(Forbidden):
            mutate(self.store, 'reset', trip_id, self.editor, self.trip['revision'], poll['id'], None, str(self.owner))
        with self.assertRaises(RevisionConflict):
            mutate(self.store, 'vote', trip_id, self.owner, poll_id=poll['id'], body={'optionId':options[1]['id']})
        self.trip = mutate(self.store, 'vote', trip_id, self.editor, poll_id=poll['id'], body={'optionId':options[1]['id']})['trip']
        self.assertTrue(self.trip['polls'][0]['completed'])
        self.trip = update_membership(self.store, trip_id, self.owner, self.trip['revision'], f'{self.editor}@example.test', True)['trip']
        self.assertCountEqual([m['id'] for m in self.trip['polls'][0]['members']], [str(self.owner), str(self.editor)])
        with self.assertRaises((Forbidden, TripNotFound)):
            mutate(self.store, 'vote', trip_id, self.editor, poll_id=poll['id'], body={'optionId':options[0]['id']})
        self.trip = mutate(self.store, 'reset', trip_id, self.owner, self.trip['revision'], poll['id'], None, str(self.owner))['trip']
        self.assertEqual([m['id'] for m in self.trip['polls'][0]['members']], [str(self.owner)])
        self.assertFalse(self.trip['polls'][0]['completed'])
        with self.assertRaises(ValueError):
            mutate(self.store, 'update', trip_id, self.owner, self.trip['revision'], poll['id'], {'category':'hotel'})

    def test_pending_activation_updates_only_incomplete_polls(self):
        from backend.app.polls import mutate
        from backend.app.membership import update_membership, activate_pending
        trip_id = self.trip['id']
        options = [{'id': str(uuid4()), 'name': n} for n in ['A', 'B']]
        self.trip = mutate(self.store, 'create', trip_id, self.owner, self.trip['revision'], body={'title':'Open', 'category':'hotel', 'options':options})['trip']
        first = self.trip['polls'][0]
        self.trip = mutate(self.store, 'vote', trip_id, self.owner, poll_id=first['id'], body={'optionId':options[0]['id']})['trip']
        self.assertTrue(self.trip['polls'][0]['completed'])
        options2 = [{'id': str(uuid4()), 'name': n} for n in ['C', 'D']]
        self.trip = mutate(self.store, 'create', trip_id, self.owner, self.trip['revision'], body={'title':'Open 2', 'category':'hotel', 'options':options2})['trip']
        with self.psycopg.connect(self.url) as db:
            db.execute('UPDATE auth.users SET email_confirmed_at=NULL WHERE id=%s', (self.editor,))
        self.trip = update_membership(self.store, trip_id, self.owner, self.trip['revision'], f'{self.editor}@example.test')['trip']
        self.assertTrue(all(len(p['members']) == 1 for p in self.trip['polls']))
        with self.psycopg.connect(self.url) as db:
            db.execute('UPDATE auth.users SET email_confirmed_at=now() WHERE id=%s', (self.editor,))
        self.assertTrue(activate_pending(lambda: self.psycopg.connect(self.url), trip_id, self.editor))
        self.trip = self.store.get_trip(trip_id, self.owner)['trip']
        by_title = {p['title']:p for p in self.trip['polls']}
        self.assertEqual(len(by_title['Open']['members']), 1)
        self.assertEqual(len(by_title['Open 2']['members']), 2)

    def test_concurrent_votes_cannot_overwrite_same_account(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from backend.app.polls import mutate
        from backend.app.store import RevisionConflict
        trip_id = self.trip['id']
        options = [{'id': str(uuid4()), 'name': name} for name in ['A', 'B']]
        self.trip = mutate(self.store, 'create', trip_id, self.owner, self.trip['revision'], body={'title':'Choose', 'category':'hotel', 'options':options})['trip']
        poll_id = self.trip['polls'][0]['id']
        barrier = Barrier(2)
        def vote(option):
            barrier.wait(timeout=10)
            try:
                mutate(self.store, 'vote', trip_id, self.owner, poll_id=poll_id, body={'optionId':option['id']})
                return 'saved'
            except RevisionConflict:
                return 'conflict'
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertCountEqual(list(pool.map(vote, options)), ['saved', 'conflict'])
        poll = self.store.get_trip(trip_id, self.owner)['trip']['polls'][0]
        self.assertTrue(poll['completed'])
        self.assertIn(poll['members'][0]['optionId'], [option['id'] for option in options])

if __name__ == '__main__': unittest.main()
