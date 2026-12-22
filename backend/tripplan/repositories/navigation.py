from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from ..models.navigation import Member, Section, default_sections
from ..models.workspace_values import InvalidWorkspace


def load_members(conn: Connection[DictRow], trip_id: UUID, *, include_contacts: bool) -> list[Member]:
    rows = conn.execute(
        "SELECT id, name, CASE WHEN %s THEN phone ELSE '' END AS phone "
        "FROM trip_members WHERE trip_id = %s AND active ORDER BY position",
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
        "UPDATE trip_members SET name = %s, phone = %s WHERE trip_id = %s AND id = %s AND active",
        (member.name, member.phone, trip_id, member.id),
    ).rowcount == 1


def remove_member(conn: Connection[DictRow], trip_id: UUID, member_id: UUID) -> bool:
    # Finance keeps historical identity and name, never the removed contact data.
    referenced = conn.execute("""
        SELECT EXISTS (SELECT 1 FROM trip_expenses WHERE trip_id = %(trip)s AND payer_id = %(member)s)
            OR EXISTS (SELECT 1 FROM trip_expense_participants WHERE trip_id = %(trip)s AND member_id = %(member)s)
            OR EXISTS (SELECT 1 FROM trip_contributions WHERE trip_id = %(trip)s AND member_id = %(member)s)
            AS referenced
        """, {"trip": trip_id, "member": member_id},
    ).fetchone()["referenced"]
    # Removing a roster row never revokes the separately granted account access.
    conn.execute("UPDATE trip_editor_grants SET roster_member_id = NULL WHERE trip_id = %s AND roster_member_id = %s",
                 (trip_id, member_id))
    command = "UPDATE trip_members SET active = FALSE, phone = ''" if referenced else "DELETE FROM trip_members"
    return conn.execute(
        command + " WHERE trip_id = %s AND id = %s AND active", (trip_id, member_id),
    ).rowcount == 1


def load_sections(raw: list[dict] | None, custom_ids: list[UUID]) -> list[Section]:
    builtin = default_sections()
    available = [*(item for item in builtin if item.id != "polls"),
                 *(Section(id=str(item), visible=True) for item in custom_ids),
                 next(item for item in builtin if item.id == "polls")]
    if raw is None:
        return available
    known = {section.id for section in available}
    saved = [Section.model_validate(item) for item in raw if item["id"] in known]
    included = {section.id for section in saved}
    combined = saved + [section for section in available if section.id not in included]
    return combined if "expenses" in included else default_expense_position(combined)


def default_expense_position(sections: list[Section]) -> list[Section]:
    expense = next(item for item in sections if item.id == "expenses")
    prior = [item for item in sections if item.id != "expenses"]
    after_members = next(i + 1 for i, item in enumerate(prior) if item.id == "members")
    return [*prior[:after_members], expense, *prior[after_members:]]


def reconcile_sections(current: list[Section], requested: list[Section]) -> list[Section]:
    requested_ids = {item.id for item in requested}
    current_ids = {item.id for item in current}
    if requested_ids == current_ids:
        return requested
    older_ids = {"itinerary", "members"}
    if requested_ids not in (
        older_ids, current_ids - {"expenses"}, current_ids - {"polls"}, current_ids - {"expenses", "polls"},
    ):
        raise InvalidWorkspace("Provide all current workspace section IDs.")
    # Legacy clients reorder only the IDs they know; preserve all other positions/visibility.
    legacy_items = iter(requested)
    return [next(legacy_items) if item.id in requested_ids else item for item in current]


def save_sections(conn: Connection[DictRow], trip_id: UUID, sections: list[Section]) -> None:
    conn.execute(
        "UPDATE trips SET workspace_sections = %s WHERE id = %s",
        (Jsonb([item.model_dump() for item in sections]), trip_id),
    )
