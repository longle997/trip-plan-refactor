from typing import Protocol

from .database import PostgresDatabase


class Sessions(Protocol):
    def issue(self, digest: str, expires_at: int, now: int, replaces: str | None) -> None: ...
    def active(self, digest: str, now: int) -> bool: ...
    def revoke(self, digest: str) -> None: ...


class PostgresSessions:
    def __init__(self, db: PostgresDatabase):
        self.db = db

    def issue(self, digest: str, expires_at: int, now: int, replaces: str | None) -> None:
        with self.db.connect() as connection:
            connection.execute("DELETE FROM local_sessions WHERE expires_at <= %s", (now,))
            if replaces is not None:
                connection.execute("DELETE FROM local_sessions WHERE digest = %s", (replaces,))
            connection.execute(
                "INSERT INTO local_sessions (digest, expires_at) VALUES (%s, %s)", (digest, expires_at)
            )

    def active(self, digest: str, now: int) -> bool:
        with self.db.connect() as connection:
            result = connection.execute(
                "SELECT 1 FROM local_sessions WHERE digest = %s AND expires_at > %s", (digest, now)
            ).fetchone()
        return result is not None

    def revoke(self, digest: str) -> None:
        with self.db.connect() as connection:
            connection.execute("DELETE FROM local_sessions WHERE digest = %s", (digest,))
