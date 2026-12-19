from collections.abc import Iterator
from contextlib import contextmanager
from os import environ

import psycopg
from psycopg.rows import DictRow, dict_row


def database_url() -> str:
    dsn = environ.get("TRIPPLAN_DATABASE_URL", "").strip()
    if not dsn:
        raise RuntimeError("Set TRIPPLAN_DATABASE_URL to a dedicated PostgreSQL database.")
    return dsn


class PostgresDatabase:
    """One explicit transaction per repository operation; never falls back to SQLite."""

    def __init__(self, dsn: str):
        self._dsn = dsn

    @contextmanager
    def connect(self, *, snapshot: bool = False) -> Iterator[psycopg.Connection[DictRow]]:
        with psycopg.connect(
            self._dsn, row_factory=dict_row, connect_timeout=5,
            application_name="tripplan-local",
        ) as connection:
            if snapshot:
                connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            yield connection
