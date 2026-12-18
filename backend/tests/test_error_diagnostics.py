import os
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException

from backend.app.dependencies import store
from backend.app.main import _database_target_kind, _failure_kind, prevent_caching


class ErrorDiagnosticsTests(unittest.IsolatedAsyncioTestCase):
    async def test_logs_categories_without_exception_or_database_secrets(self):
        async def fail(_request):
            raise RuntimeError('password authentication failed secret-password')

        with patch.dict(os.environ, {'DATABASE_URL': 'postgresql://user:private-value@localhost/db'}):
            with self.assertLogs('backend.app.main', level='ERROR') as logs:
                response = await prevent_caching(None, fail)
        self.assertEqual(response.status_code, 500)
        self.assertIn('database-authentication', logs.output[0])
        self.assertIn('loopback', logs.output[0])
        self.assertNotIn('private-value', logs.output[0])
        self.assertNotIn('secret-password', logs.output[0])

    def test_classifies_safe_target_types(self):
        with patch.dict(os.environ, {'DATABASE_URL': 'postgresql://u:p@db.test.supabase.co/db'}):
            self.assertEqual(_database_target_kind(), 'supabase-direct')
        self.assertEqual(_failure_kind(Exception('network is unreachable')), 'database-network')

    def test_api_store_disables_prepared_statements_for_the_pooler(self):
        request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace()))
        with patch.dict(os.environ, {'DATABASE_URL': 'postgresql://u:p@pooler.supabase.com/db'}):
            with patch('psycopg.connect') as connect:
                store(request)._connect()
        connect.assert_called_once()
        self.assertEqual(connect.call_args.args[0], 'postgresql://u:p@pooler.supabase.com/db')
        self.assertIn('prepare_threshold', connect.call_args.kwargs)
        self.assertIsNone(connect.call_args.kwargs['prepare_threshold'])

    def test_missing_psycopg_is_unavailable(self):
        request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace()))
        with patch.dict(os.environ, {'DATABASE_URL': 'postgresql://u:p@pooler.supabase.com/db'}):
            with patch.dict(sys.modules, {'psycopg': None}):
                with self.assertRaises(HTTPException) as ctx:
                    store(request)
        self.assertEqual(ctx.exception.status_code, 503)


if __name__ == '__main__':
    unittest.main()
