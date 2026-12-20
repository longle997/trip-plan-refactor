from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from ..models.navigation import Member, Section, default_sections
from ..models.workspace_values import InvalidWorkspace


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


def load_sections(raw: list[dict] | None, custom_ids: list[UUID]) -> list[Section]:
    available = [*default_sections(), *(Section(id=str(item), visible=True) for item in custom_ids)]
    if raw is None:
        return available
    known = {section.id for section in available}
    saved = [Section.model_validate(item) for item in raw if item["id"] in known]
    included = {section.id for section in saved}
    return saved + [section for section in available if section.id not in included]


def reconcile_sections(current: list[Section], requested: list[Section]) -> list[Section]:
    requested_ids = {item.id for item in requested}
    if requested_ids == {item.id for item in current}:
        return requested
    legacy_ids = {"itinerary", "members"}
    if requested_ids != legacy_ids:
        raise InvalidWorkspace("Provide all current workspace section IDs.")
    # Old clients can reorder their two tabs without disturbing other saved tabs.
    legacy_items = iter(requested)
    return [next(legacy_items) if item.id in legacy_ids else item for item in current]


def save_sections(conn: Connection[DictRow], trip_id: UUID, sections: list[Section]) -> None:
    conn.execute(
        "UPDATE trips SET workspace_sections = %s WHERE id = %s",
        (Jsonb([item.model_dump() for item in sections]), trip_id),
    )
