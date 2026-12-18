"""Provision the requested initial admin through Supabase's trusted Auth API."""
import os
from contextlib import closing

import httpx

ADMIN_EMAIL = 'admin@email.com'
INITIAL_PASSWORD = 'Ahihi123!@#'


def bootstrap(connect, client, url, key):
    # Never grant privileges to a pre-existing account merely because its email
    # matches. This also leaves existing passwords and grants untouched.
    with closing(connect()) as conn, conn.transaction(), conn.cursor() as cur:
        cur.execute('SELECT id FROM auth.users WHERE lower(email) = %s', (ADMIN_EMAIL,))
        if cur.fetchone():
            return 'existing'
    headers = {'apikey': key}
    if not key.startswith('sb_secret_'):
        headers['Authorization'] = 'Bearer ' + key
    response = client.post(url.rstrip('/') + '/auth/v1/admin/users', headers=headers,
                           json={'email': ADMIN_EMAIL, 'password': INITIAL_PASSWORD, 'email_confirm': True},
                           timeout=15, follow_redirects=False)
    if response.status_code not in (200, 201):
        raise RuntimeError('Administrator creation failed; inspect Supabase Auth configuration.')
    from uuid import UUID
    try:
        identity = UUID(response.json()['id'])
    except (ValueError, TypeError, KeyError):
        raise RuntimeError('Auth returned an invalid user; manual reconciliation is required.') from None
    with closing(connect()) as conn, conn.transaction(), conn.cursor() as cur:
        cur.execute('INSERT INTO trip_plan.global_admins(user_id) VALUES (%s)', (identity,))
    return 'created'


def main():
    from .store import open_connection
    for name in ('DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY'):
        if not os.getenv(name):
            raise SystemExit(f'{name} is required')
    with httpx.Client() as client:
        result = bootstrap(lambda: open_connection(os.environ['DATABASE_URL']), client,
                           os.environ['SUPABASE_URL'], os.environ['SUPABASE_SECRET_KEY'])
    print('Administrator created.' if result == 'created' else 'Account already exists; credentials and permissions unchanged.')


if __name__ == '__main__':
    main()
