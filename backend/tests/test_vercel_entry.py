import sys
import unittest
import os
import types
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import vercel_entry


class VercelEntryTests(unittest.IsolatedAsyncioTestCase):
    async def test_api_prefix_is_removed_before_forwarding(self):
        seen = []

        async def inner(scope, receive, send):
            seen.append(scope)

        scope = {'type': 'http', 'path': '/api/health', 'raw_path': b'/api/health'}
        with patch.object(vercel_entry, 'tripplan_app', inner):
            await vercel_entry.app(scope, None, None)
        self.assertEqual(seen[0]['path'], '/health')
        self.assertEqual(seen[0]['raw_path'], b'/health')
        self.assertEqual(scope['path'], '/api/health')

    async def test_cleanup_requires_configured_secret(self):
        from app.routers.system import scheduled_cleanup

        with patch.dict(os.environ, {'CRON_SECRET': 'test-secret'}):
            with self.assertRaises(HTTPException) as error:
                await scheduled_cleanup('Bearer incorrect')
            self.assertEqual(error.exception.status_code, 401)
            cleanup_module = types.ModuleType('app.cleanup')
            cleanup_module.run_once = lambda: None
            with patch.dict(sys.modules, {'app.cleanup': cleanup_module}):
                with patch('app.routers.system.run_in_threadpool', new_callable=AsyncMock) as runner:
                    self.assertEqual(await scheduled_cleanup('Bearer test-secret'), {'ok': True})
                    runner.assert_awaited_once_with(cleanup_module.run_once)


if __name__ == '__main__':
    unittest.main()
