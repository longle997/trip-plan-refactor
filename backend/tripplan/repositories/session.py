from typing import Protocol

from .database import SqliteDatabase


class Sessions(Protocol):
    def issue(self, digest: str, expires_at: int, now: int, replaces: str | None) -> None: ...
    def active(self, digest: str, now: int) -> bool: ...
    def revoke(self, digest: str) -> None: ...


class SqliteSessions:
    def __init__(self, db: SqliteDatabase):
        self.db = db

    def initialize(self) -> None:
        with self.db.connect() as connection:
            connection.executescript("""
                CREATE TABLE IF NOT EXISTS local_sessions (
                    digest TEXT PRIMARY KEY,
                    expires_at INTEGER NOT NULL
                );
                CREATE INDEX IF NOT EXISTS local_sessions_by_expiry ON local_sessions(expires_at);
            """)

    def issue(self, digest: str, expires_at: int, now: int, replaces: str | None) -> None:
        with self.db.connect() as connection:
            connection.execute("DELETE FROM local_sessions WHERE expires_at <= ?", (now,))
            if replaces is not None:
                connection.execute("DELETE FROM local_sessions WHERE digest = ?", (replaces,))
            connection.execute(
                "INSERT INTO local_sessions (digest, expires_at) VALUES (?, ?)", (digest, expires_at)
            )

    def active(self, digest: str, now: int) -> bool:
        with self.db.connect() as connection:
            result = connection.execute(
                "SELECT 1 FROM local_sessions WHERE digest = ? AND expires_at > ?", (digest, now)
            ).fetchone()
        return result is not None

    def revoke(self, digest: str) -> None:
        with self.db.connect() as connection:
            connection.execute("DELETE FROM local_sessions WHERE digest = ?", (digest,))
