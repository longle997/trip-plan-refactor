"""Create unique schemas in a caller-supplied *disposable* local PostgreSQL database."""
from os import environ
from uuid import uuid4

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo

from tripplan.migrate import VERSIONS, migrate
from tripplan.repositories.database import PostgresDatabase


def test_base_dsn() -> str:
    dsn = environ.get("TRIPPLAN_TEST_DATABASE_URL", "")
    params = conninfo_to_dict(dsn)
    if params.get("host") not in ("localhost", "127.0.0.1", "::1") or params.get("hostaddr"):
        raise RuntimeError("Set TRIPPLAN_TEST_DATABASE_URL to an explicit disposable loopback PostgreSQL database.")
    return dsn


def create_schema(test_case, *, apply=True) -> str:
    dsn = test_base_dsn()
    name = "tripplan_test_" + uuid4().hex
    with psycopg.connect(dsn) as conn:
        conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(name)))

    def drop():
        with psycopg.connect(dsn) as conn:
            conn.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(name)))

    test_case.addCleanup(drop)
    isolated = make_conninfo(dsn, options=f"-c search_path={name}")
    if apply:
        migrate(PostgresDatabase(isolated), VERSIONS[-1])
    return isolated
