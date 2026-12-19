#!/usr/bin/env bash
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
out="${TRIPPLAN_EVIDENCE:-"$root/test-results/$(date -u +%Y%m%dT%H%M%SZ)-$$"}"
mkdir -p -- "$out"
out="$(cd -- "$out" && pwd)"

py="${PYTHON:-python3}"
export TRIPPLAN_EVIDENCE="$out" PYTHONDONTWRITEBYTECODE=1
export PYTHONPATH="$root/backend/tests${PYTHONPATH:+:$PYTHONPATH}"
schema="tripplan_e2e_$("$py" -c 'from uuid import uuid4; print(uuid4().hex)')"
api_pid= web_pid=
cleanup() {
  if [[ -n "$api_pid" ]]; then kill "$api_pid" 2>/dev/null || true; wait "$api_pid" 2>/dev/null || true; fi
  if [[ -n "$web_pid" ]]; then kill "$web_pid" 2>/dev/null || true; wait "$web_pid" 2>/dev/null || true; fi
  "$py" "$root/tests/e2e/postgres_fixture.py" drop "$schema"
}
trap cleanup EXIT
TRIPPLAN_DATABASE_URL="$("$py" "$root/tests/e2e/postgres_fixture.py" create "$schema")"
export TRIPPLAN_DATABASE_URL
read -r api web < <("$py" -c 'import socket; a,b=[socket.socket() for _ in range(2)]; a.bind(("127.0.0.1",0)); b.bind(("127.0.0.1",0)); print(a.getsockname()[1], b.getsockname()[1])')
export TRIPPLAN_TEST_BASE="http://127.0.0.1:$web"
export TRIPPLAN_FRONTEND_ORIGIN="$TRIPPLAN_TEST_BASE"
export TRIPPLAN_API_TARGET="http://127.0.0.1:$api"
unset HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy
(
  cd "$root/backend"
  exec "$py" -m uvicorn tripplan.main:create_app --factory --no-proxy-headers --host 127.0.0.1 --port "$api"
) >"$out/backend.log" 2>&1 &
api_pid=$!
(
  cd "$root/frontend"
  exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$web" --strictPort
) >"$out/frontend.log" 2>&1 &
web_pid=$!
for _ in $(seq 1 80); do
  if curl -fsS "$TRIPPLAN_TEST_BASE/api/health" >/dev/null 2>&1; then break; fi
  kill -0 "$api_pid" "$web_pid" 2>/dev/null || break
  sleep .25
done
if ! curl -fsS "$TRIPPLAN_TEST_BASE/api/health" >/dev/null; then
  tail -40 "$out/backend.log" "$out/frontend.log"
  exit 1
fi
node "$root/tests/e2e/four-day.mjs" | tee "$out/browser.log"
printf 'Evidence: %s\n' "$out"
