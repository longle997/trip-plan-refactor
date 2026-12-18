import importlib
import os
import sys
import types
import unittest
from unittest.mock import MagicMock, patch


class CleanupBatchTests(unittest.TestCase):
    def test_processes_abandoned_assets_and_reports_remaining_failed_queue(self):
        driver = types.ModuleType('psycopg')
        driver.connect = MagicMock()
        required = {key: 'x' * 40 for key in (
            'DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY',
            'SUPABASE_STORAGE_BUCKET', 'API_PUBLIC_URL', 'UPLOAD_TICKET_SECRET')}
        service = MagicMock()
        service.queue_abandoned_asset.side_effect = [True, True, False]
        service.cleanup_next.return_value = False
        conn = service._connect.return_value
        conn.cursor.return_value.__enter__.return_value.fetchone.return_value = (True,)
        with patch.dict(sys.modules, {'psycopg': driver}), patch.dict(os.environ, required):
            module = importlib.import_module('backend.app.cleanup')
            with patch.object(module, 'StorageService', return_value=service):
                with self.assertRaisesRegex(RuntimeError, 'did not complete'):
                    module.run_once()
        self.assertEqual(service.queue_abandoned_asset.call_count, 3)


if __name__ == '__main__':
    unittest.main()
