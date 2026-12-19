"""Manage an isolated schema for the browser smoke suite."""
from sys import argv

import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo

# Imported from backend/tests by the local runner.
from pg_fixture import test_base_dsn
from tripplan.migrate import VERSIONS, migrate
from tripplan.repositories.database import PostgresDatabase

command, name = argv[1:3]
if not name.startswith("tripplan_e2e_") or not name.removeprefix("tripplan_e2e_").isalnum():
    raise SystemExit("Invalid disposable schema name")
root_dsn = test_base_dsn()
isolated = make_conninfo(root_dsn, options=f"-c search_path={name}")
with psycopg.connect(root_dsn) as conn:
    if command == "create":
        conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(name)))
    elif command == "drop":
        conn.execute(sql.SQL("DROP SCHEMA IF EXISTS {} CASCADE").format(sql.Identifier(name)))
    else:
        raise SystemExit("Expected create or drop")
if command == "create":
    migrate(PostgresDatabase(isolated), VERSIONS[-1])
    print(isolated)
