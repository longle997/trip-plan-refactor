import hashlib
import unittest
from unittest.mock import MagicMock
from uuid import uuid4

from backend.app.store import (
    Forbidden, RevisionConflict, TripNotFound, TripStore, UnsupportedTripContent, _role,
)


class AccessTests(unittest.TestCase):
    def test_global_admin_gets_owner_access_to_another_trip(self):
        self.assertEqual(_role(uuid4(), [], None, uuid4(), None, is_admin=True), 'owner')
    def test_roles_are_trip_specific_and_view_tokens_are_hash_checked(self):
        owner, editor, other = uuid4(), uuid4(), uuid4()
        digest = hashlib.sha256(b'secret-view-key').digest()
        self.assertEqual(_role(owner, [editor], digest, owner, None), 'owner')
        self.assertEqual(_role(owner, [editor], digest, editor, None), 'editor')
        self.assertEqual(_role(owner, [editor], digest, other, 'secret-view-key'), 'viewer')
        self.assertIsNone(_role(owner, [editor], digest, other, 'wrong'))
        self.assertIsNone(_role(owner, [], digest, None, ''))
        self.assertIsNone(_role(owner, [], digest, None, 'x' * 513))

    def test_snapshot_refuses_to_leak_asset_without_proxy(self):
        cursor = MagicMock()
        image_id = uuid4()
        cursor.fetchall.side_effect = [
            [(image_id, 'receipt')], [], [], [], [], [], [],
            [(uuid4(), 'Dinner', 5, 'A', None, None, '', image_id, {})],
        ]
        with self.assertRaises(UnsupportedTripContent):
            TripStore(lambda: None)._snapshot(cursor, uuid4(), (uuid4(), 'Trip', 'parts', 1), 'viewer')

    def test_get_trip_does_not_return_data_for_missing_or_invalid_token(self):
        cursor = MagicMock()
        cursor.fetchone.side_effect = [(uuid4(), 'Private', 'parts', 1), (hashlib.sha256(b'valid').digest(),)]
        cursor.fetchall.return_value = []
        with self.assertRaises(TripNotFound):
            TripStore._locked_trip(cursor, uuid4(), None, 'bad')
        self.assertIn('FOR SHARE', cursor.execute.call_args_list[0].args[0])
        self.assertEqual(cursor.execute.call_count, 3)

    def test_owner_action_locks_then_rejects_editor_and_stale_revision(self):
        conn = MagicMock()
        cur = conn.cursor.return_value.__enter__.return_value
        cur.fetchone.side_effect = [(uuid4(), 'Trip', 'parts', 4), None, (False,)]
        editor = uuid4()
        cur.fetchall.return_value = [(editor,)]
        store = TripStore(lambda: conn)
        with self.assertRaises(Forbidden):
            store.delete_trip(uuid4(), editor, 4)
        self.assertIn('FOR UPDATE', cur.execute.call_args_list[0].args[0])
        self.assertFalse(any('DELETE FROM' in call.args[0] for call in cur.execute.call_args_list))

        conn = MagicMock()
        cur = conn.cursor.return_value.__enter__.return_value
        owner = uuid4()
        cur.fetchone.side_effect = [(owner, 'Trip', 'parts', 4), None]
        cur.fetchall.return_value = []
        with self.assertRaises(RevisionConflict):
            TripStore(lambda: conn).delete_trip(uuid4(), owner, 3)
        self.assertFalse(any('DELETE FROM' in call.args[0] for call in cur.execute.call_args_list))


# Supply a disposable PostgreSQL database containing the project's migrations.
# This is never run against an implicitly selected or production database.
import os
from copy import deepcopy

@unittest.skipUnless(os.environ.get('TRIPPLAN_TEST_DATABASE_URL'), 'Requires explicit disposable PostgreSQL URL')
class PostgresRoundTripTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import psycopg
        cls.psycopg = psycopg
        cls.url = os.environ['TRIPPLAN_TEST_DATABASE_URL']

    def setUp(self):
        self.owner, self.other = uuid4(), uuid4()
        with self.psycopg.connect(self.url) as db:
            db.execute('insert into auth.users(id,email) values (%s,%s),(%s,%s)', (self.owner, f'{self.owner}@example.test', self.other, f'{self.other}@example.test'))
        self.store = TripStore(lambda: self.psycopg.connect(self.url), lambda trip, asset: f'/trips/{trip}/assets/{asset}')
        self.created = self.store.create_trip(self.owner, 'Đà Lạt', 'parts', '2026-12-30')
        self.trip_id = self.created['trip']['id']

    def test_expense_time_roundtrip_clear_and_legacy_save(self):
        trip = deepcopy(self.created['trip'])
        expense_id = str(uuid4())
        trip['expenses'] = [{'id': expense_id, 'name': 'Meal', 'amount': 60, 'payer': 'An', 'date': '2026-12-16', 'time': '14:35', 'notes': '', 'values': {}}]
        saved = self.store.save_trip(self.trip_id, self.owner, 1, trip)['trip']
        self.assertEqual(saved['expenses'][0]['time'], '14:35')
        legacy = deepcopy(saved)
        legacy['expenses'][0].pop('time')
        saved = self.store.save_trip(self.trip_id, self.owner, 2, legacy)['trip']
        self.assertEqual(saved['expenses'][0]['time'], '14:35')
        saved['expenses'][0]['time'] = ''
        saved = self.store.save_trip(self.trip_id, self.owner, 3, saved)['trip']
        self.assertEqual(saved['expenses'][0]['time'], '')
        saved['expenses'][0]['time'] = '25:00'
        with self.assertRaises(ValueError):
            self.store.save_trip(self.trip_id, self.owner, 4, saved)

    def test_settlement_roundtrip_preserves_history_and_rejects_legacy_write(self):
        trip = deepcopy(self.created['trip'])
        person_id, expense_id, deposit_id = (str(uuid4()) for _ in range(3))
        trip['people'] = [{'id': person_id, 'name': 'An', 'phone': '', 'values': {}}]
        trip['expenses'] = [{'id': expense_id, 'name': 'Bữa ăn', 'amount': 60, 'payer': 'An', 'date': '', 'notes': '', 'values': {}}]
        trip['fund'] = {'initial': 100, 'contributions': []}
        trip['settlement'] = {'version': 1, 'people': [{'id': person_id, 'name': 'An'}],
                              'expenses': {expense_id: {'mode': 'selected', 'participantIds': [person_id], 'payerId': person_id}},
                              'deposits': [{'id': deposit_id, 'personId': person_id, 'amount': 100, 'kind': 'initial', 'date': ''}]}
        saved = self.store.save_trip(self.trip_id, self.owner, 1, trip)['trip']
        self.assertEqual(saved['settlement'], trip['settlement'])
        erased = deepcopy(saved)
        erased['settlement']['expenses'] = {}
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id, self.owner, 2, erased)
        replaced = deepcopy(saved)
        replaced['people'] = [{'id': str(uuid4()), 'name': 'An', 'phone': '', 'values': {}}]
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id, self.owner, 2, replaced)
        legacy = deepcopy(saved)
        legacy.pop('settlement')
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id, self.owner, 2, legacy)
        saved['people'] = []
        historical = self.store.save_trip(self.trip_id, self.owner, 2, saved)['trip']
        self.assertEqual(historical['settlement']['people'][0]['name'], 'An')
        self.assertEqual(historical['settlement']['expenses'][expense_id]['participantIds'], [person_id])
        self.assertEqual(self.store.get_trip(self.trip_id, self.owner)['trip']['settlement'], historical['settlement'])
        added_id = str(uuid4())
        historical['fund']['contributions'].append({'id': added_id, 'amount': 20, 'date': '2026-12-09'})
        historical['settlement']['deposits'].append({'id': added_id, 'personId': person_id, 'amount': 20, 'kind': 'additional', 'date': '2026-12-09'})
        saved_addition = self.store.save_trip(self.trip_id, self.owner, 3, historical)['trip']
        self.assertEqual(saved_addition['settlement']['deposits'][-1]['amount'], 20)
        invalid = deepcopy(saved_addition)
        invalid['settlement']['deposits'][-1]['amount'] = 21
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id, self.owner, 4, invalid)
        self.assertEqual(self.store.get_trip(self.trip_id, self.owner)['trip']['settlement'], saved_addition['settlement'])

    def test_legacy_import_cannot_clear_expenses_after_last_member_removed(self):
        trip = deepcopy(self.created['trip'])
        person_id, expense_id, deposit_id = (str(uuid4()) for _ in range(3))
        trip['people'] = [{'id': person_id, 'name': 'An', 'phone': '', 'values': {}}]
        trip['expenses'] = [{'id': expense_id, 'name': 'Meal', 'amount': 60, 'payer': 'An', 'date': '', 'notes': '', 'values': {}}]
        trip['fund'] = {'initial': 100, 'contributions': []}
        trip['settlement'] = {'version': 1, 'people': [{'id': person_id, 'name': 'An'}], 'expenses': {},
                              'deposits': [{'id': deposit_id, 'personId': person_id, 'amount': 100, 'kind': 'initial', 'date': ''}]}
        saved = self.store.save_trip(self.trip_id, self.owner, 1, trip)['trip']
        saved['people'] = []
        archived = self.store.save_trip(self.trip_id, self.owner, 2, saved)['trip']
        replacement = deepcopy(archived)
        replacement['expenses'] = []
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id, self.owner, 3, replacement)
        current = self.store.get_trip(self.trip_id, self.owner)['trip']
        self.assertEqual([entry['id'] for entry in current['expenses']], [expense_id])
        self.assertEqual(current['revision'], 3)

    def test_transit_arrival_date_round_trip_and_legacy_client(self):
        trip = deepcopy(self.created['trip'])
        trip['transit'] = [{'id': str(uuid4()), 'name': 'Night bus', 'mode': 'Car', 'start': '22:00', 'arrival': '06:00', 'date': '2026-12-30', 'arrivalDate': '2026-12-31', 'pickup': 'Station', 'phone': '', 'values': {}}]
        saved = self.store.save_trip(self.trip_id, self.owner, 1, trip)['trip']
        self.assertEqual(saved['transit'][0]['arrivalDate'], '2026-12-31')
        legacy = deepcopy(saved)
        legacy['transit'][0].pop('arrivalDate')
        preserved = self.store.save_trip(self.trip_id, self.owner, 2, legacy)['trip']
        self.assertEqual(preserved['transit'][0]['arrivalDate'], '2026-12-31')
        cleared = deepcopy(preserved)
        cleared['transit'][0]['arrivalDate'] = ''
        self.assertEqual(self.store.save_trip(self.trip_id, self.owner, 3, cleared)['trip']['transit'][0]['arrivalDate'], '')
        invalid = deepcopy(cleared)
        invalid['transit'][0]['arrivalDate'] = '2026-02-30'
        with self.assertRaises(ValueError):
            self.store.save_trip(self.trip_id, self.owner, 4, invalid)

    def tearDown(self):
        with self.psycopg.connect(self.url) as db:
            db.execute('delete from trip_plan.hotel_photos where trip_id=%s', (self.trip_id,))
            db.execute('delete from trip_plan.food_place_photos where trip_id=%s', (self.trip_id,))
            db.execute('delete from trip_plan.check_in_photos where trip_id=%s', (self.trip_id,))
            db.execute('delete from trip_plan.trip_covers where trip_id=%s', (self.trip_id,))
            db.execute('delete from trip_plan.expenses where trip_id=%s', (self.trip_id,))
            db.execute('delete from trip_plan.trips where id=%s', (self.trip_id,))
            db.execute('delete from auth.users where id in (%s,%s)', (self.owner, self.other))
            db.execute("delete from trip_plan.storage_cleanup_queue where object_key like 'test-%'")

    def test_correct_initial_and_one_top_up_preserves_other_entries(self):
        trip = deepcopy(self.created['trip'])
        for field in ('ownerId', 'members', 'revision', 'shareKey'): trip.pop(field, None)
        first, second = str(uuid4()), str(uuid4())
        trip['fund'] = {'initial': 100, 'contributions': [{'id': first, 'amount': 50, 'date': '2026-12-06'}, {'id': second, 'amount': 80}]}
        self.store.save_trip(self.trip_id, self.owner, 1, trip)
        trip['fund']['initial'] = 125
        trip['fund']['contributions'][0]['amount'] = 70
        trip['fund']['contributions'][0]['date'] = '2026-12-07'
        corrected = self.store.save_trip(self.trip_id, self.owner, 2, trip)['trip']['fund']
        self.assertEqual(corrected, {'initial': 125, 'contributions': [{'id': first, 'amount': 70, 'date': '2026-12-07'}, {'id': second, 'amount': 80, 'date': ''}]})
        self.assertEqual(self.store.get_trip(self.trip_id, self.owner)['trip']['fund'], corrected)
        with self.assertRaises(RevisionConflict): self.store.save_trip(self.trip_id, self.owner, 2, trip)
        invalid = deepcopy(trip); invalid['fund']['contributions'][1]['amount'] = 0
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id, self.owner, 3, invalid)
        invalid = deepcopy(trip); invalid['fund']['initial'] = -1
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id, self.owner, 3, invalid)
        invalid = deepcopy(trip); invalid['fund']['contributions'][0]['date'] = '2026-02-30'
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id, self.owner, 3, invalid)
        removed = deepcopy(trip); removed['fund']['contributions'].pop()
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id, self.owner, 3, removed)
        reordered = deepcopy(trip); reordered['fund']['contributions'].reverse()
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id, self.owner, 3, reordered)
        with self.assertRaises(TripNotFound): self.store.save_trip(self.trip_id, self.other, 3, trip)
        self.assertEqual(self.store.get_trip(self.trip_id, self.owner)['trip']['fund'], corrected)
        legacy = deepcopy(trip); legacy['fund']['contributions'][0].pop('date')
        self.assertEqual(self.store.save_trip(self.trip_id, self.owner, 3, legacy)['trip']['fund'], corrected)

    def test_global_admin_has_owner_access_and_revocation_takes_effect(self):
        with self.assertRaises(TripNotFound):
            self.store.get_trip(self.trip_id, self.other)
        with self.psycopg.connect(self.url) as db:
            db.execute('insert into trip_plan.global_admins(user_id) values (%s)', (self.other,))
        self.assertEqual(self.store.get_trip(self.trip_id, self.other)['role'], 'owner')
        self.assertEqual(self.store.rotate_share(self.trip_id, self.other, 1)['role'], 'owner')
        with self.psycopg.connect(self.url) as db:
            db.execute('delete from trip_plan.global_admins where user_id=%s', (self.other,))
        with self.assertRaises(TripNotFound):
            self.store.get_trip(self.trip_id, self.other)

    def test_full_content_roundtrip_funds_assets_and_rollback(self):
        trip = self.created['trip']
        key = trip.pop('shareKey')
        trip.pop('members'); trip.pop('ownerId'); trip.pop('revision')
        day = trip['days'][0]
        activity_id, person_id, expense_id, hotel_id, transit_id, rental_id = (str(uuid4()) for _ in range(6))
        column_id, custom_id, custom_col, custom_row = (str(uuid4()) for _ in range(4))
        asset_id = str(uuid4())
        with self.psycopg.connect(self.url) as db:
            db.execute('insert into trip_plan.assets(id,trip_id,object_key,original_name,mime_type,size_bytes) values (%s,%s,%s,%s,%s,%s)', (asset_id,self.trip_id,f'test-{asset_id}','image.png','image/png',10))
        day['activities'] = [{'id':activity_id,'part':'Morning','name':'Breakfast','detail':'','location':'Park','map':'','time':'07:30','note':'','values':{column_id:'note'}}]
        trip['columns']={'itinerary':[{'id':column_id,'name':'Note','type':'text','choices':[]}], custom_id:[{'id':custom_col,'name':'Type','type':'selection','choices':['A','B']}]}
        trip['people']=[{'id':person_id,'name':'An','phone':'0123','values':{}}]
        trip['expenses']=[{'id':expense_id,'name':'Lunch','amount':200,'payer':'An','date':'','notes':'','bill':{'id':asset_id,'url':'https://ignored.test'},'values':{}}]
        trip['hotels']=[{'id':hotel_id,'name':'Inn','location':'Dalat','phone':'','photos':[{'id':asset_id}],'values':{}}]
        trip['transit']=[{'id':transit_id,'name':'Airport shuttle','mode':'Car','start':'07:00','arrival':'08:00','pickup':'Hotel','phone':'','date':'','values':{}}]
        trip['rentalVehicles']=[{'id':rental_id,'name':'Shop','phone':'','location':'Center','pickupDate':'','returnDate':'','values':{}}]
        trip['customSections']=[{'id':custom_id,'name':'Ideas','rows':[{'id':custom_row,'name':'Place','values':{custom_col:'A'}}]}]
        trip['sectionOrder'] += [custom_id]
        trip['fund']={'initial':100,'contributions':[{'id':str(uuid4()),'amount':50}]}
        trip['coverImage']={'id':asset_id}
        trip['votes']={str(self.owner):hotel_id}
        saved=self.store.save_trip(self.trip_id,self.owner,1,trip)
        self.assertEqual(saved['trip']['revision'],2)
        self.assertEqual(saved['trip']['days'][0]['activities'][0]['time'],'07:30')
        self.assertEqual(saved['trip']['expenses'][0]['bill']['url'],f'/trips/{self.trip_id}/assets/{asset_id}')
        self.assertEqual(saved['trip']['customSections'][0]['rows'][0]['values'][custom_col],'A')
        self.assertEqual(saved['trip']['fund']['initial'],100)
        self.assertEqual(saved['trip']['transit'][0]['name'], 'Airport shuttle')
        self.assertEqual(self.store.get_trip(self.trip_id,None,key)['role'],'viewer')
        # Legacy hotel votes are retired while hotel data remains available.
        with self.psycopg.connect(self.url) as db:
            db.execute('insert into trip_plan.hotel_votes(trip_id,voter_id,hotel_id) values (%s,%s,%s)', (self.trip_id,self.other,hotel_id))
        updated=deepcopy(saved['trip']); updated.pop('ownerId'); updated.pop('members'); updated.pop('revision')
        updated['transit'][0].pop('name')  # Older clients must not erase saved names.
        updated['votes']={str(self.owner):hotel_id, str(self.other):'not-a-valid-id'}
        result=self.store.save_trip(self.trip_id,self.owner,2,updated)
        self.assertEqual(result['trip']['transit'][0]['name'], 'Airport shuttle')
        self.assertEqual(result['trip']['votes'], {})
        self.assertEqual(result['trip']['hotels'][0]['id'], hotel_id)
        bad=deepcopy(updated);bad['fund']=None
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id,self.owner,3,bad)
        self.assertEqual(self.store.get_trip(self.trip_id,self.owner)['trip']['revision'],3)
        with self.assertRaises(RevisionConflict): self.store.save_trip(self.trip_id,self.owner,2,updated)
        invalid=deepcopy(updated); invalid['days'][0]['activities'][0]['map']='javascript:alert(1)'
        with self.assertRaises(ValueError): self.store.save_trip(self.trip_id,self.owner,3,invalid)
        self.assertEqual(self.store.get_trip(self.trip_id,self.owner)['trip']['revision'],3)
        # Excel-style replacement clears standard sections and votes while
        # preserving the custom section, custom definitions, cover and fund.
        replacement=deepcopy(updated)
        replacement['days']=[{'id':str(uuid4()),'date':'','activities':[]}]
        for key in ('people','expenses','hotels','transit','rentalVehicles'): replacement[key]=[]
        replacement['votes']={}
        replaced=self.store.save_trip(self.trip_id,self.owner,3,replacement)['trip']
        self.assertEqual(replaced['customSections'][0]['id'],custom_id)
        self.assertEqual(replaced['fund']['initial'],100)
        self.assertEqual(replaced['votes'],{})
        self.assertEqual(replaced['expenses'],[])
        self.assertEqual(replaced['coverImage']['id'],asset_id)

    def test_pending_editor_visible_only_to_authorized_members(self):
        with self.psycopg.connect(self.url) as db:
            db.execute('insert into trip_plan.pending_editors(trip_id,email) values (%s,%s)', (self.trip_id,'pending@example.test'))
        owner = self.store.get_trip(self.trip_id,self.owner)['trip']
        viewer = self.store.get_trip(self.trip_id,None,self.created['trip']['shareKey'])['trip']
        self.assertIn('pending@example.test',owner['members'])
        self.assertNotIn('members',viewer)

    def test_owner_can_delete_assets_and_cleanup_is_queued(self):
        asset, hotel = str(uuid4()), str(uuid4())
        key = f'test-{asset}'
        with self.psycopg.connect(self.url) as db:
            db.execute('insert into trip_plan.assets(id,trip_id,object_key,original_name,mime_type,size_bytes) values (%s,%s,%s,%s,%s,%s)', (asset,self.trip_id,key,'image.png','image/png',10))
            db.execute('insert into trip_plan.trip_covers(trip_id,asset_id) values (%s,%s)',(self.trip_id,asset))
            db.execute('insert into trip_plan.hotels(id,trip_id,position,name,location) values (%s,%s,0,%s,%s)',(hotel,self.trip_id,'Inn','Dalat'))
            db.execute('insert into trip_plan.hotel_photos(trip_id,hotel_id,asset_id,position) values (%s,%s,%s,0)',(self.trip_id,hotel,asset))
            db.execute('insert into trip_plan.expenses(trip_id,position,name,payer,amount,receipt_asset_id) values (%s,0,%s,%s,1,%s)',(self.trip_id,'Cost','An',asset))
        self.store.delete_trip(self.trip_id,self.owner,1)
        with self.psycopg.connect(self.url) as db:
            self.assertEqual(db.execute('select count(*) from trip_plan.storage_cleanup_queue where object_key=%s',(key,)).fetchone()[0],1)

    def test_older_client_keeps_checkin_location_and_can_explicitly_clear_it(self):
        trip = deepcopy(self.created['trip'])
        for key in ('shareKey', 'members', 'ownerId', 'revision'):
            trip.pop(key, None)
        trip['checkIns'] = [{'id': str(uuid4()), 'place': 'Langbiang', 'location': 'Lạc Dương', 'fee': '50k'}]
        saved = self.store.save_trip(self.trip_id, self.owner, 1, trip)['trip']
        old_client = deepcopy(saved)
        for key in ('ownerId', 'members', 'revision'):
            old_client.pop(key, None)
        old_client['checkIns'][0].pop('location')
        preserved = self.store.save_trip(self.trip_id, self.owner, 2, old_client)['trip']
        self.assertEqual(preserved['checkIns'][0]['location'], 'Lạc Dương')
        cleared = deepcopy(preserved)
        for key in ('ownerId', 'members', 'revision'):
            cleared.pop(key, None)
        cleared['checkIns'][0]['location'] = ''
        self.assertEqual(self.store.save_trip(self.trip_id, self.owner, 3, cleared)['trip']['checkIns'][0]['location'], '')

    def test_checkin_photos_roundtrip_legacy_preservation_and_cleanup(self):
        trip = deepcopy(self.created['trip'])
        first, second = str(uuid4()), str(uuid4())
        with self.psycopg.connect(self.url) as db:
            for asset_id in (first, second):
                db.execute('insert into trip_plan.assets(id,trip_id,object_key,original_name,mime_type,size_bytes) values (%s,%s,%s,%s,%s,%s)',
                           (asset_id, self.trip_id, f'test-{asset_id}', 'place.png', 'image/png', 10))
        trip['checkIns'] = [{'id': str(uuid4()), 'place': 'Langbiang', 'location': 'Đà Lạt', 'fee': '', 'photos': [{'id': first}, {'id': second}]}]
        saved = self.store.save_trip(self.trip_id, self.owner, 1, trip)['trip']
        self.assertEqual([photo['id'] for photo in saved['checkIns'][0]['photos']], [first, second])
        self.assertTrue(saved['checkIns'][0]['photos'][0]['url'].endswith(first))
        legacy = deepcopy(saved)
        legacy['checkIns'][0].pop('photos')
        kept = self.store.save_trip(self.trip_id, self.owner, 2, legacy)['trip']
        self.assertEqual([photo['id'] for photo in kept['checkIns'][0]['photos']], [first, second])
        import httpx
        from backend.app.storage import StorageService
        with httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(200, content=b'x' * 10))) as client:
            storage = StorageService(lambda: self.psycopg.connect(self.url), client, supabase_url='http://localhost:54321',
                                     service_key='test-key', bucket='images', api_url='http://localhost:8000', ticket_secret=b'x' * 32)
            self.assertEqual(storage.read(self.trip_id, first, None, self.created['trip']['shareKey']), (b'x' * 10, 'image/png'))
            with self.assertRaises(TripNotFound):
                storage.read(self.trip_id, first, None, 'invalid')
            with self.psycopg.connect(self.url) as db:
                db.execute("update trip_plan.assets set created_at=now() - interval '3 hours' where id in (%s,%s)", (first, second))
            self.assertFalse(storage.queue_abandoned_asset())
        kept['checkIns'][0]['photos'] = [{'id': second}]
        updated = self.store.save_trip(self.trip_id, self.owner, 3, kept)['trip']
        self.assertEqual([photo['id'] for photo in updated['checkIns'][0]['photos']], [second])
        with self.psycopg.connect(self.url) as db:
            self.assertIsNone(db.execute('select id from trip_plan.assets where id=%s', (first,)).fetchone())
            self.assertIsNotNone(db.execute('select id from trip_plan.assets where id=%s', (second,)).fetchone())
            self.assertIsNotNone(db.execute('select object_key from trip_plan.storage_cleanup_queue where object_key=%s', (f'test-{first}',)).fetchone())

    def test_favourite_text_and_images_stay_independent(self):
        trip = deepcopy(self.created['trip'])
        for key in ('shareKey', 'members', 'ownerId', 'revision'):
            trip.pop(key, None)
        self.assertIn('favourite', trip['sectionOrder'])
        self.assertEqual(trip['checkIns'], [])
        self.assertEqual(trip['foodPlaces'], [])
        first, second = str(uuid4()), str(uuid4())
        with self.psycopg.connect(self.url) as db:
            for asset_id in (first, second):
                db.execute('insert into trip_plan.assets(id,trip_id,object_key,original_name,mime_type,size_bytes) values (%s,%s,%s,%s,%s,%s)', (asset_id, self.trip_id, f'test-{asset_id}', 'menu.png', 'image/png', 10))
        trip['checkIns'] = [{'id': str(uuid4()), 'place': ' Langbiang ', 'location': ' Lạc Dương ', 'fee': '50k'}]
        food_id = str(uuid4())
        trip['foodPlaces'] = [{'id': food_id, 'name': 'Tư Béo', 'location': '321 Hai Bà Trưng', 'priceText': '150k', 'hours': '10:00', 'eaten': False, 'photos': [{'id': first}, {'id': second}]}]
        saved = self.store.save_trip(self.trip_id, self.owner, 1, trip)['trip']
        self.assertEqual(saved['checkIns'][0]['place'], 'Langbiang')
        self.assertEqual(saved['checkIns'][0]['location'], 'Lạc Dương')
        self.assertEqual(saved['checkIns'][0]['fee'], '50k')
        self.assertEqual(saved['foodPlaces'][0]['priceText'], '150k')
        self.assertEqual([photo['id'] for photo in saved['foodPlaces'][0]['photos']], [first, second])
        self.assertTrue(saved['foodPlaces'][0]['photos'][0]['url'].endswith(first))
        updated = deepcopy(saved)
        for key in ('ownerId', 'members', 'revision'):
            updated.pop(key, None)
        updated['foodPlaces'][0]['photos'] = updated['foodPlaces'][0]['photos'][1:]
        again = self.store.save_trip(self.trip_id, self.owner, 2, updated)['trip']
        self.assertEqual(again['foodPlaces'][0]['priceText'], '150k')
        self.assertEqual([photo['id'] for photo in again['foodPlaces'][0]['photos']], [second])
        too_long = deepcopy(again)
        for key in ('ownerId', 'members', 'revision'):
            too_long.pop(key, None)
        too_long['checkIns'][0]['fee'] = 'x' * 161
        with self.assertRaises(ValueError):
            self.store.save_trip(self.trip_id, self.owner, 3, too_long)
        removed = deepcopy(again)
        for key in ('ownerId', 'members', 'revision'):
            removed.pop(key, None)
        removed['sectionOrder'] = [key for key in removed['sectionOrder'] if key != 'favourite']
        with self.assertRaises(ValueError):
            self.store.save_trip(self.trip_id, self.owner, 3, removed)
        with self.assertRaises(TripNotFound):
            self.store.save_trip(self.trip_id, self.other, 3, again)
        self.assertEqual(self.store.get_trip(self.trip_id, self.owner)['trip']['foodPlaces'][0]['priceText'], '150k')


if __name__ == '__main__':
    unittest.main()
