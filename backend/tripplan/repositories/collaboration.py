from typing import Literal
from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow

from ..models.collaboration import EditorGrant, Principal
from .database import PostgresDatabase
from .polls import sync_incomplete

EditorRole = Literal["owner", "editor"]


class AccessDenied(Exception):
    """Private trips return the same result whether absent or unauthorized."""


def role_for(conn: Connection[DictRow], trip_id: UUID, user_id: UUID | None) -> EditorRole | None:
    if user_id is None:
        return None
    row = conn.execute(
        """SELECT t.owner_id = %(user)s AS owner,
                  EXISTS (SELECT 1 FROM trip_editor_grants g WHERE g.trip_id = t.id AND g.user_id = %(user)s) AS editor
             FROM trips t WHERE t.id = %(trip)s AND t.owner_id IS NOT NULL""",
        {"user": user_id, "trip": trip_id},
    ).fetchone()
    return None if not row else "owner" if row["owner"] else "editor" if row["editor"] else None


def lock_for(conn: Connection[DictRow], trip_id: UUID, actor: UUID, *, owner_only: bool = False) -> tuple[int, EditorRole]:
    # Membership mutations and trip writes obey the same lock order. Authorization
    # is queried *after* acquiring the lock, not in a pre-lock snapshot.
    trip = conn.execute("SELECT revision FROM trips WHERE id = %s FOR UPDATE", (trip_id,)).fetchone()
    role = role_for(conn, trip_id, actor) if trip else None
    if role is None or (owner_only and role != "owner"):
        raise AccessDenied
    return trip["revision"], role


class CollaborationRepository:
    def __init__(self, db: PostgresDatabase):
        self.db = db

    def activate(self, principal: Principal, trip_id: UUID | None = None) -> None:
        with self.db.connect() as conn:
            params = (principal.email,) if trip_id is None else (principal.email, trip_id)
            condition = "" if trip_id is None else " AND trip_id = %s"
            candidates = conn.execute(
                "SELECT trip_id FROM trip_editor_grants WHERE email = %s AND user_id IS NULL" +
                condition + " ORDER BY trip_id", params,
            ).fetchall()
            for row in candidates:
                trip = row["trip_id"]
                locked = conn.execute(
                    "SELECT owner_id FROM trips WHERE id = %s FOR UPDATE", (trip,),
                ).fetchone()
                if not locked or not locked["owner_id"] or locked["owner_id"] == principal.id:
                    continue
                changed = conn.execute(
                    """UPDATE trip_editor_grants g SET user_id = %(user)s
                         WHERE g.trip_id = %(trip)s AND g.email = %(email)s AND g.user_id IS NULL
                         AND NOT EXISTS (SELECT 1 FROM trip_editor_grants x
                                         WHERE x.trip_id = g.trip_id AND x.user_id = %(user)s)""",
                    {"user": principal.id, "trip": trip, "email": principal.email},
                ).rowcount
                if changed and sync_incomplete(conn, trip):
                    conn.execute("UPDATE trips SET revision = revision + 1 WHERE id = %s", (trip,))

    def list_grants(self, trip_id: UUID, actor: UUID) -> list[EditorGrant]:
        with self.db.connect(snapshot=True) as conn:
            if role_for(conn, trip_id, actor) != "owner":
                raise AccessDenied
            return self._grants(conn, trip_id)

    def change(self, trip_id: UUID, actor: UUID, email: str, *, revoke: bool) -> list[EditorGrant]:
        with self.db.connect() as conn:
            lock_for(conn, trip_id, actor, owner_only=True)
            if revoke:
                removed = conn.execute(
                    "DELETE FROM trip_editor_grants WHERE trip_id = %s AND email = %s RETURNING user_id",
                    (trip_id, email),
                ).fetchone()
                if removed and removed["user_id"] is not None and sync_incomplete(conn, trip_id):
                    conn.execute("UPDATE trips SET revision = revision + 1 WHERE id = %s", (trip_id,))
            else:
                conn.execute(
                    "INSERT INTO trip_editor_grants (trip_id, email) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                    (trip_id, email),
                )
            return self._grants(conn, trip_id)

    @staticmethod
    def _grants(conn: Connection[DictRow], trip_id: UUID) -> list[EditorGrant]:
        rows = conn.execute(
            """SELECT email, CASE WHEN user_id IS NULL THEN 'pending' ELSE 'active' END AS status
                 FROM trip_editor_grants WHERE trip_id = %s ORDER BY email""",
            (trip_id,),
        ).fetchall()
        return [EditorGrant.model_validate(row) for row in rows]
