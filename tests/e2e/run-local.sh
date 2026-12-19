#!/usr/bin/env bash
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
out="${TRIPPLAN_EVIDENCE:-"$root/test-results/$(date -u +%Y%m%dT%H%M%SZ)-$$"}"
mkdir -p -- "$out"
out="$(cd -- "$out" && pwd)"
db="$(mktemp -d)"
py="${PYTHON:-python3}"
export TRIPPLAN_EVIDENCE="$out" PYTHONDONTWRITEBYTECODE=1
read -r api web < <("$py" -c 'import socket; a,b=[socket.socket() for _ in range(2)]; a.bind(("127.0.0.1",0)); b.bind(("127.0.0.1",0)); print(a.getsockname()[1], b.getsockname()[1])')
export TRIPPLAN_TEST_BASE="http://127.0.0.1:$web"
export TRIPPLAN_FRONTEND_ORIGIN="$TRIPPLAN_TEST_BASE"
export TRIPPLAN_API_TARGET="http://127.0.0.1:$api"
unset HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy
(
  cd "$root/backend"
  export TRIPPLAN_DB_PATH="$db/tripplan.sqlite3"
  exec "$py" -m uvicorn tripplan.main:create_app --factory --no-proxy-headers --host 127.0.0.1 --port "$api"
) >"$out/backend.log" 2>&1 &
api_pid=$!
(
  cd "$root/frontend"
  exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$web" --strictPort
) >"$out/frontend.log" 2>&1 &
web_pid=$!
cleanup() {
  kill "$api_pid" "$web_pid" 2>/dev/null || true
  wait "$api_pid" 2>/dev/null || true
  wait "$web_pid" 2>/dev/null || true
  rm -f -- "$db/tripplan.sqlite3" "$db/tripplan.sqlite3-shm" "$db/tripplan.sqlite3-wal" "$db/tripplan.sqlite3-journal"
  rmdir -- "$db" || true
}
trap cleanup EXIT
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
