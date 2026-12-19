from uuid import UUID

from .database import PostgresDatabase


class AuthSessions:
    def __init__(self, database: PostgresDatabase):
        self.database = database

    def active(self, session_id: UUID, user_id: UUID) -> bool:
        with self.database.connect(snapshot=True) as connection:
            return connection.execute(
                "SELECT 1 FROM auth.sessions WHERE id = %s AND user_id = %s",
                (session_id, user_id),
            ).fetchone() is not None
