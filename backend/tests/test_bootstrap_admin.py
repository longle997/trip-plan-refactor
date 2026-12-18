import unittest
from unittest.mock import MagicMock
from uuid import uuid4

from backend.app.bootstrap_admin import bootstrap


class BootstrapTests(unittest.TestCase):
    def test_existing_email_is_never_reset_or_granted_access(self):
        conn = MagicMock()
        cursor = conn.cursor.return_value.__enter__.return_value
        cursor.fetchone.return_value = (uuid4(),)
        client = MagicMock()
        self.assertEqual(bootstrap(lambda: conn, client, 'https://auth.example', 'server-key'), 'existing')
        client.post.assert_not_called()
        self.assertFalse(any('INSERT' in call.args[0] for call in cursor.execute.call_args_list))

    def test_created_user_is_registered_once_by_verified_id(self):
        conn = MagicMock()
        cursor = conn.cursor.return_value.__enter__.return_value
        cursor.fetchone.return_value = None
        identity = uuid4()
        client = MagicMock()
        client.post.return_value.status_code = 200
        client.post.return_value.json.return_value = {'id': str(identity)}
        self.assertEqual(bootstrap(lambda: conn, client, 'https://auth.example', 'server-key'), 'created')
        self.assertEqual(cursor.execute.call_args.args[1], (identity,))
        self.assertIn('trip_plan.global_admins', cursor.execute.call_args.args[0])
