#!/bin/sh
set -eu
# Only the standard local stack is supported. Never pair the CLI's local
# migration target with credentials pointing at an unrelated environment.
[ "$#" -eq 1 ] && [ "$1" = "--local" ] || { echo 'Usage: sh scripts/migrate-with-admin.sh --local' >&2; exit 2; }
python3 - <<'PY'
import os
from urllib.parse import urlsplit
api = urlsplit(os.environ.get('SUPABASE_URL', ''))
db = urlsplit(os.environ.get('DATABASE_URL', ''))
if api.scheme != 'http' or api.hostname not in ('localhost', '127.0.0.1', '::1') or api.port != 54321 or db.scheme not in ('postgres', 'postgresql') or db.hostname not in ('localhost', '127.0.0.1', '::1') or db.port != 54322 or db.path != '/postgres':
    raise SystemExit('Expected the standard local Supabase API and database URLs; refusing bootstrap.')
PY
npx --no-install supabase migration up --local
python3 -m backend.app.bootstrap_admin
