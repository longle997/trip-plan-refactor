import unittest
from uuid import UUID
import httpx
from fastapi import HTTPException
from backend.app.auth import authenticate

URL = 'https://auth.example'
KEY = 'publishable-test-key'
USER_ID = 'e35ddbcc-06ee-4aef-9156-5ff18f6c734a'

class AuthenticationTests(unittest.IsolatedAsyncioTestCase):
    async def run_auth(self, header, handler):
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await authenticate(header, supabase_url=URL, publishable_key=KEY, client=client)

    async def test_unverified_email_cannot_authenticate(self):
        def handler(request):
            return httpx.Response(200, json={'id': USER_ID, 'email': 'user@example.test', 'email_confirmed_at': None})
        with self.assertRaises(HTTPException) as raised:
            await self.run_auth('Bearer token-value', handler)
        self.assertEqual(raised.exception.status_code, 401)

    async def test_verified_user_id_and_request_headers(self):
        def handler(request):
            self.assertEqual(str(request.url), URL + '/auth/v1/user')
            self.assertEqual(request.headers['Authorization'], 'Bearer token-value')
            self.assertEqual(request.headers['apikey'], KEY)
            return httpx.Response(200, json={'id': USER_ID, 'email_confirmed_at': '2026-01-01T00:00:00Z'})
        self.assertEqual(await self.run_auth('Bearer token-value', handler), UUID(USER_ID))

    async def test_guest_and_invalid_credentials(self):
        def handler(request):
            return httpx.Response(401)
        self.assertIsNone(await self.run_auth(None, handler))
        for header in ['Basic abc', 'Bearer', 'Bearer a b', 'Bearer invalid']:
            with self.subTest(header=header), self.assertRaises(HTTPException) as raised:
                await self.run_auth(header, handler)
            self.assertEqual(raised.exception.status_code, 401)

    async def test_auth_service_failure_fails_closed(self):
        for handler in [lambda request: httpx.Response(500), lambda request: httpx.Response(200, json={'id': 'invalid'})]:
            with self.assertRaises(HTTPException) as raised:
                await self.run_auth('Bearer valid-looking', handler)
            self.assertEqual(raised.exception.status_code, 503)

    async def test_unavailable_service_and_redirect_fail_closed(self):
        def timeout(request):
            raise httpx.ConnectTimeout('not reachable', request=request)
        for handler in [timeout, lambda request: httpx.Response(302, headers={'Location': 'https://untrusted.example'}), lambda request: httpx.Response(200, text='not json')]:
            with self.subTest(handler=handler), self.assertRaises(HTTPException) as raised:
                await self.run_auth('Bearer token', handler)
            self.assertEqual(raised.exception.status_code, 503)

    async def test_shared_client_does_not_share_user_credentials(self):
        ids = {'token-one': USER_ID, 'token-two': 'a8e2f0d5-1b23-426c-988d-491bf6462116'}
        def handler(request):
            return httpx.Response(200, json={'id': ids[request.headers['Authorization'].split()[1]], 'email_confirmed_at': '2026-01-01T00:00:00Z'})
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            for token, identity in ids.items():
                value = await authenticate(f'Bearer {token}', supabase_url=URL, publishable_key=KEY, client=client)
                self.assertEqual(value, UUID(identity))
            self.assertNotIn('Authorization', client.headers)

if __name__ == '__main__':
    unittest.main()
