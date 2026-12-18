"""API integration against an explicitly supplied disposable PostgreSQL DB."""
import os
import unittest
from uuid import uuid4
import httpx
from backend.app.main import app, current_user
from backend.app.store import TripStore

DSN = os.environ.get('TRIPPLAN_TEST_DATABASE_URL')

@unittest.skipUnless(DSN, 'No disposable PostgreSQL database supplied')
class IntegratedApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        import psycopg
        self.psycopg = psycopg
        self.owner, self.invitee = uuid4(), uuid4()
        self.email = f'{self.invitee}@example.test'
        with psycopg.connect(DSN) as conn:
            conn.execute('insert into auth.users(id,email,email_confirmed_at) values (%s,%s,now()),(%s,%s,null)', (self.owner, f'{self.owner}@example.test', self.invitee, self.email))
        self.actor = self.owner
        async def identity(): return self.actor
        app.dependency_overrides[current_user] = identity
        app.state.store = TripStore(lambda: psycopg.connect(DSN), asset_url=lambda trip_id, asset_id: f'/trips/{trip_id}/assets/{asset_id}')
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test')
        self.trip_id = None

    async def asyncTearDown(self):
        await self.client.aclose()
        app.dependency_overrides.clear()
        del app.state.store
        with self.psycopg.connect(DSN) as conn:
            if self.trip_id: conn.execute('delete from trip_plan.trips where id=%s', (self.trip_id,))
            conn.execute('delete from auth.users where id in (%s,%s)', (self.owner, self.invitee))

    async def test_create_edit_pending_activation_and_viewer_access(self):
        created = await self.client.post('/trips', json={'title': 'Test', 'mode': 'parts', 'date': '2026-12-30'})
        self.assertEqual(created.status_code, 201, created.text)
        trip = created.json()['trip']; self.trip_id = trip['id']; key = trip.pop('shareKey')
        listed = await self.client.get('/trips')
        self.assertEqual(listed.status_code, 200, listed.text)
        self.assertEqual(listed.json()['trips'], [{'id': self.trip_id, 'title': 'Test', 'date': '2026-12-30', 'role': 'owner'}])
        with self.psycopg.connect(DSN) as conn:
            conn.execute('insert into trip_plan.trip_editors(trip_id,user_id) values (%s,%s)', (self.trip_id, self.owner))
        self.assertEqual(len((await self.client.get('/trips')).json()['trips']), 1)
        self.actor = uuid4()
        self.assertEqual((await self.client.get('/trips')).json()['trips'], [])
        self.actor = self.owner
        for field in ('revision', 'ownerId', 'members'): trip.pop(field, None)
        trip['days'][0]['activities'].append({'id': str(uuid4()), 'name':'Walk', 'part':'Morning', 'detail':'', 'location':'', 'map':'', 'time':'09:00', 'note':'', 'values':{}})
        saved = await self.client.put(f'/trips/{self.trip_id}', json=trip, headers={'If-Match':'"1"'})
        self.assertEqual(saved.status_code, 200, saved.text)
        invite = await self.client.post(f'/trips/{self.trip_id}/members', json={'email':self.email}, headers={'If-Match':'"2"'})
        self.assertEqual(invite.status_code, 200, invite.text)
        self.assertIn(self.email, invite.json()['trip']['members'])
        self.actor = self.invitee
        self.assertEqual((await self.client.get(f'/trips/{self.trip_id}')).status_code, 404)
        self.assertEqual((await self.client.get('/trips')).json()['trips'], [])
        with self.psycopg.connect(DSN) as conn:
            conn.execute('update auth.users set email_confirmed_at=now() where id=%s', (self.invitee,))
        editor_list = await self.client.get('/trips')
        self.assertEqual(editor_list.json()['trips'][0]['role'], 'editor')
        editor = await self.client.get(f'/trips/{self.trip_id}')
        self.assertEqual(editor.status_code, 200, editor.text)
        self.assertEqual(editor.json()['role'], 'editor')
        self.actor = None
        self.assertEqual((await self.client.get('/trips')).status_code, 401)
        viewer = await self.client.get(f'/trips/{self.trip_id}', headers={'X-Trip-View-Key':key})
        self.assertEqual(viewer.status_code, 200, viewer.text)
        self.assertEqual(viewer.json()['role'], 'viewer')
        self.assertEqual((await self.client.get(f'/trips/{self.trip_id}/share/validate', headers={'X-Trip-View-Key':key})).status_code, 204)
        self.assertEqual((await self.client.get(f'/trips/{self.trip_id}/share/validate', headers={'X-Trip-View-Key':'bad'})).status_code, 404)
        self.assertEqual(viewer.json()['trip']['days'][0]['activities'][0]['name'], 'Walk')
        self.assertEqual((await self.client.put(f'/trips/{self.trip_id}', json=trip, headers={'If-Match':'"3"', 'X-Trip-View-Key':key})).status_code, 401)
        self.actor = self.owner
        removed = await self.client.post(f'/trips/{self.trip_id}/members', json={'email':self.email, 'remove':True}, headers={'If-Match':'"4"'})
        self.assertEqual(removed.status_code, 200, removed.text)
        self.actor = self.invitee
        self.assertEqual((await self.client.get('/trips')).json()['trips'], [])

    async def test_private_image_upload_and_revocation(self):
        import io
        from PIL import Image
        from backend.app.storage import StorageService
        objects = {}
        def storage_handler(request):
            key = str(request.url).split('/trip-assets/', 1)[-1]
            if request.method == 'POST':
                objects[key] = request.content
                return httpx.Response(200, json={})
            if request.method == 'GET':
                return httpx.Response(200, content=objects[key]) if key in objects else httpx.Response(404)
            return httpx.Response(500)
        client = httpx.Client(transport=httpx.MockTransport(storage_handler))
        app.state.image_store = StorageService(lambda: self.psycopg.connect(DSN), client,
            supabase_url='http://127.0.0.1:54321', service_key='fake', bucket='trip-assets',
            api_url='http://127.0.0.1:8000', ticket_secret=b'a' * 32)
        try:
            created = await self.client.post('/trips', json={'title':'Images','mode':'parts'})
            self.assertEqual(created.status_code, 201, created.text)
            trip = created.json()['trip']; self.trip_id = trip['id']; key = trip.pop('shareKey')
            for field in ('revision','ownerId','members'): trip.pop(field, None)
            stream = io.BytesIO(); Image.new('RGB',(2,2),'red').save(stream, 'PNG'); image = stream.getvalue()
            initialized = await self.client.post(f'/trips/{self.trip_id}/uploads', json={'name':'test.png','type':'image/png','size':len(image)})
            self.assertEqual(initialized.status_code, 200, initialized.text)
            data = initialized.json(); asset_id = data['id']
            uploaded = await self.client.put(f'/trips/{self.trip_id}/uploads/{asset_id}/data', headers=data['headers'], content=image)
            self.assertEqual(uploaded.status_code, 200, uploaded.text)
            complete = await self.client.post(f'/trips/{self.trip_id}/uploads/{asset_id}/complete')
            self.assertEqual(complete.status_code, 200, complete.text)
            trip['coverImage'] = complete.json()
            saved = await self.client.put(f'/trips/{self.trip_id}', json=trip, headers={'If-Match':'"1"'})
            self.assertEqual(saved.status_code, 200, saved.text)
            self.actor = None
            viewed = await self.client.get(f'/trips/{self.trip_id}/assets/{asset_id}', headers={'X-Trip-View-Key':key})
            self.assertEqual(viewed.status_code, 200, viewed.text)
            self.assertEqual(viewed.content, image)
            self.actor = self.owner
            rotated = await self.client.post(f'/trips/{self.trip_id}/share/rotate', headers={'If-Match':'"2"'})
            self.assertEqual(rotated.status_code, 200, rotated.text)
            self.assertEqual((await self.client.get(f'/trips/{self.trip_id}/share/validate', headers={'X-Trip-View-Key':key})).status_code, 404)
            self.actor = None
            self.assertEqual((await self.client.get(f'/trips/{self.trip_id}/assets/{asset_id}', headers={'X-Trip-View-Key':key})).status_code, 404)
        finally:
            del app.state.image_store
            client.close()
