from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from ..models.navigation import Member, Section, default_sections


def load_members(conn: Connection[DictRow], trip_id: UUID, *, include_contacts: bool) -> list[Member]:
    rows = conn.execute(
        "SELECT id, name, CASE WHEN %s THEN phone ELSE '' END AS phone "
        "FROM trip_members WHERE trip_id = %s ORDER BY position",
        (include_contacts, trip_id),
    ).fetchall()
    return [Member.model_validate(row) for row in rows]


def insert_member(conn: Connection[DictRow], trip_id: UUID, member: Member) -> None:
    conn.execute(
        "INSERT INTO trip_members (trip_id, id, name, phone) VALUES (%s, %s, %s, %s)",
        (trip_id, member.id, member.name, member.phone),
    )


def update_member(conn: Connection[DictRow], trip_id: UUID, member: Member) -> bool:
    return conn.execute(
        "UPDATE trip_members SET name = %s, phone = %s WHERE trip_id = %s AND id = %s",
        (member.name, member.phone, trip_id, member.id),
    ).rowcount == 1


def remove_member(conn: Connection[DictRow], trip_id: UUID, member_id: UUID) -> bool:
    return conn.execute(
        "DELETE FROM trip_members WHERE trip_id = %s AND id = %s", (trip_id, member_id),
    ).rowcount == 1


def load_sections(raw: list[dict] | None) -> list[Section]:
    return default_sections() if raw is None else [Section.model_validate(item) for item in raw]


def save_sections(conn: Connection[DictRow], trip_id: UUID, sections: list[Section]) -> None:
    conn.execute(
        "UPDATE trips SET workspace_sections = %s WHERE id = %s",
        (Jsonb([item.model_dump() for item in sections]), trip_id),
    )
