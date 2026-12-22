from collections.abc import Iterator
from contextlib import contextmanager
from os import environ

import psycopg
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import DictRow, dict_row


def database_url() -> str:
    dsn = environ.get("TRIPPLAN_DATABASE_URL", "").strip()
    if not dsn:
        raise RuntimeError("Set TRIPPLAN_DATABASE_URL to a dedicated PostgreSQL database.")
    return dsn


def _transport_options(dsn: str) -> dict[str, str]:
    """Require TLS for a database on another machine unless the DSN says otherwise."""
    params = conninfo_to_dict(dsn)
    host = str(params.get("host") or environ.get("PGHOST", ""))
    local = not host or host.startswith("/") or host in ("localhost", "127.0.0.1", "::1")
    return {} if local or "sslmode" in params else {"sslmode": "require"}


class PostgresDatabase:
    """One explicit transaction per repository operation; never falls back to SQLite."""

    def __init__(self, dsn: str):
        self._dsn = dsn
        self._options = _transport_options(dsn)

    @contextmanager
    def connect(self, *, snapshot: bool = False) -> Iterator[psycopg.Connection[DictRow]]:
        # A transaction-mode pooler may hand each transaction a different server
        # connection, so server-side prepared statements must stay off.
        with psycopg.connect(
            self._dsn, row_factory=dict_row, connect_timeout=5, prepare_threshold=None,
            application_name="tripplan", **self._options,
        ) as connection:
            if snapshot:
                connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            yield connection
