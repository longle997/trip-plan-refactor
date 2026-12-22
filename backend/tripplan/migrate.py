"""Apply or roll back versioned SQL against a dedicated TripPlan database."""
import argparse
from importlib.resources import files

from psycopg import Connection
from psycopg.rows import DictRow

from .repositories.database import PostgresDatabase, database_url

VERSIONS = tuple(range(1, 19))
MIGRATION_LOCK = 45821027


def _script(version: int, direction: str) -> str:
    return files("tripplan.repositories").joinpath("sql", f"{version:04d}_{direction}.sql").read_text()


def migrate(db: PostgresDatabase, target: int, *, downgrade_only: bool = False) -> tuple[int, ...]:
    if target not in (0, *VERSIONS):
        raise ValueError("Unknown migration target.")
    with db.connect() as conn:
        _refuse_data_api_schema(conn)
        conn.execute("SELECT pg_advisory_xact_lock(%s)", (MIGRATION_LOCK,))
        conn.execute(
            "CREATE TABLE IF NOT EXISTS tripplan_schema_history (version integer PRIMARY KEY)"
        )
        applied = tuple(row["version"] for row in conn.execute(
            "SELECT version FROM tripplan_schema_history ORDER BY version"
        ).fetchall())
        if applied != VERSIONS[:len(applied)]:
            raise RuntimeError("Unrecognized TripPlan migration history.")
        target_versions = tuple(version for version in VERSIONS if version <= target)
        if downgrade_only and len(target_versions) > len(applied):
            raise RuntimeError("Downgrade target cannot be ahead of the installed schema.")
        for version in reversed(applied[target:]):
            conn.execute(_script(version, "down"))
            conn.execute("DELETE FROM tripplan_schema_history WHERE version = %s", (version,))
        for version in target_versions[len(applied):]:
            conn.execute(_script(version, "up"))
            conn.execute("INSERT INTO tripplan_schema_history (version) VALUES (%s)", (version,))
        return target_versions


def _refuse_data_api_schema(conn: Connection[DictRow]) -> None:
    """Supabase serves `public` to browsers, so TripPlan must not create tables there."""
    target = conn.execute(
        "SELECT current_schema() AS schema, to_regrole('anon') IS NOT NULL AS has_data_api"
    ).fetchone()
    if target["has_data_api"] and target["schema"] in (None, "public", "graphql_public"):
        raise RuntimeError(
            "Refusing to migrate the public schema of a Supabase database. "
            "Connect as the dedicated role created by scripts/supabase_setup.sql."
        )


def status(db: PostgresDatabase) -> tuple[int, ...]:
    with db.connect(snapshot=True) as conn:
        table = conn.execute("SELECT to_regclass('tripplan_schema_history') AS name").fetchone()
        if not table["name"]:
            return ()
        return tuple(row["version"] for row in conn.execute(
            "SELECT version FROM tripplan_schema_history ORDER BY version"
        ).fetchall())


def require_current(db: PostgresDatabase) -> None:
    if status(db) != VERSIONS:
        raise RuntimeError("TripPlan database needs migrations: python -m tripplan.migrate up")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("up", "status", "downgrade"))
    parser.add_argument("--target", type=int, choices=(0, *VERSIONS))
    parser.add_argument("--allow-data-loss", action="store_true", help="Required when dropping the initial schema")
    args = parser.parse_args()
    if args.command == "downgrade":
        if args.target is None:
            parser.error("downgrade requires --target")
        if args.target == 0 and not args.allow_data_loss:
            parser.error("target 0 drops all TripPlan tables; add --allow-data-loss to confirm")
    elif args.target is not None or args.allow_data_loss:
        parser.error("--target and --allow-data-loss are only for downgrade")
    db = PostgresDatabase(database_url())
    versions = status(db) if args.command == "status" else migrate(
        db, VERSIONS[-1] if args.command == "up" else args.target,
        downgrade_only=args.command == "downgrade"
    )
    print("TripPlan schema versions:", ", ".join(map(str, versions)) or "(none)")


if __name__ == "__main__":
    main()
