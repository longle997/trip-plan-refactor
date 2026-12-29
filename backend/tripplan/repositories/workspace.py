"""Section SQL and validations called within the trip authorization/revision lock."""
from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from ..models.columns import ItineraryColumn
from ..models.navigation import MAX_CUSTOM_SECTIONS
from ..models.workspace import BuiltinColumnKind, CustomSection, SectionData, SectionEntry
from ..models.workspace_values import InvalidWorkspace, builtin_fields, builtin_values, validated_name
from .itinerary_columns import check_values


def custom_sections(conn: Connection[DictRow], trip_id: UUID) -> list[CustomSection]:
    rows = conn.execute(
        "SELECT id, title, columns FROM trip_custom_sections WHERE trip_id = %s ORDER BY position",
        (trip_id,),
    ).fetchall()
    return [CustomSection.model_validate(row) for row in rows]


def load_builtin_columns(conn: Connection[DictRow], trip_id: UUID) -> dict[BuiltinColumnKind, list[ItineraryColumn]]:
    rows = conn.execute(
        "SELECT kind, columns FROM trip_builtin_columns WHERE trip_id = %s", (trip_id,),
    ).fetchall()
    return {row["kind"]: [ItineraryColumn.model_validate(item) for item in row["columns"]] for row in rows}


def load_section_data(conn: Connection[DictRow], trip_id: UUID, *, include_contacts: bool) -> SectionData:
    rows = conn.execute(
        "SELECT id, kind, section_id, values_json AS values FROM trip_section_entries "
        "WHERE trip_id = %s ORDER BY position", (trip_id,),
    ).fetchall()
    if not include_contacts:
        for row in rows:
            if row["kind"] in ("lodging", "ride", "rental"):
                row["values"]["phone"] = ""
    return SectionData(
        entries=[SectionEntry.model_validate(row) for row in rows],
        custom_sections=custom_sections(conn, trip_id),
        builtin_columns=load_builtin_columns(conn, trip_id),
    )


def _column_values(values: dict[str, str], columns: list[ItineraryColumn]) -> dict[str, str]:
    extra: dict[UUID, str] = {}
    for raw_id, value in values.items():
        try:
            column_id = UUID(raw_id)
        except ValueError:
            raise InvalidWorkspace("That custom column does not exist.") from None
        if str(column_id) != raw_id:
            raise InvalidWorkspace("Use the exact custom column ID.")
        extra[column_id] = value.strip()
    return {str(key): value for key, value in check_values(columns, extra).items()}


def _custom_values(values: dict[str, str], section: CustomSection) -> dict[str, str]:
    return {
        "name": validated_name(values.get("name", "")),
        **_column_values({key: value for key, value in values.items() if key != "name"}, section.columns),
    }


def write_entry(conn: Connection[DictRow], trip_id: UUID, entry: SectionEntry, *, edit: bool) -> bool:
    if edit:
        current = conn.execute(
            "SELECT kind, section_id FROM trip_section_entries WHERE trip_id = %s AND id = %s",
            (trip_id, entry.id),
        ).fetchone()
        if current is None:
            return False
        if (current["kind"], current["section_id"]) != (entry.kind, entry.section_id):
            raise InvalidWorkspace("A row cannot be moved into another section by editing it.")
    if entry.section_id is None:
        fields = set(builtin_fields(entry.kind))
        values = builtin_values(entry.kind, {
            key: value for key, value in entry.values.items() if key in fields
        })
        extra = {key: value for key, value in entry.values.items() if key not in fields}
        if extra:
            columns = load_builtin_columns(conn, trip_id).get(entry.kind, [])
            values.update(_column_values(extra, columns))
    else:
        row = conn.execute(
            "SELECT id, title, columns FROM trip_custom_sections WHERE trip_id = %s AND id = %s",
            (trip_id, entry.section_id),
        ).fetchone()
        if row is None:
            return False
        values = _custom_values(entry.values, CustomSection.model_validate(row))
    if edit:
        conn.execute(
            "UPDATE trip_section_entries SET values_json = %s WHERE trip_id = %s AND id = %s",
            (Jsonb(values), trip_id, entry.id),
        )
    else:
        conn.execute(
            "INSERT INTO trip_section_entries (id, trip_id, kind, section_id, values_json) VALUES (%s, %s, %s, %s, %s)",
            (entry.id, trip_id, entry.kind, entry.section_id, Jsonb(values)),
        )
    return True


def remove_entry(conn: Connection[DictRow], trip_id: UUID, entry_id: UUID) -> bool:
    return conn.execute(
        "DELETE FROM trip_section_entries WHERE trip_id = %s AND id = %s", (trip_id, entry_id),
    ).rowcount == 1


def write_custom_section(
    conn: Connection[DictRow], trip_id: UUID, section: CustomSection, confirmed: list[UUID], *, edit: bool,
) -> bool:
    sections = custom_sections(conn, trip_id)
    previous = next((existing for existing in sections if existing.id == section.id), None)
    if edit and previous is None:
        return False
    if any(existing.title.casefold() == section.title.casefold() and existing.id != section.id for existing in sections):
        raise InvalidWorkspace("Custom section names must be distinct.")
    if not edit and len(sections) >= MAX_CUSTOM_SECTIONS:
        raise InvalidWorkspace(f"A trip can have at most {MAX_CUSTOM_SECTIONS} custom sections.")

    _change_columns(conn, trip_id, "custom", section.id, previous.columns if previous else [],
                    section.columns, confirmed)
    columns = Jsonb([column.model_dump(mode="json") for column in section.columns])
    if edit:
        conn.execute(
            "UPDATE trip_custom_sections SET title = %s, columns = %s WHERE trip_id = %s AND id = %s",
            (section.title, columns, trip_id, section.id),
        )
    else:
        conn.execute(
            "INSERT INTO trip_custom_sections (id, trip_id, title, columns) VALUES (%s, %s, %s, %s)",
            (section.id, trip_id, section.title, columns),
        )
    return True


def write_builtin_columns(
    conn: Connection[DictRow], trip_id: UUID, kind: BuiltinColumnKind,
    columns: list[ItineraryColumn], confirmed: list[UUID],
) -> None:
    previous = load_builtin_columns(conn, trip_id).get(kind, [])
    _change_columns(conn, trip_id, kind, None, previous, columns, confirmed)
    if columns:
        conn.execute(
            "INSERT INTO trip_builtin_columns (trip_id, kind, columns) VALUES (%s, %s, %s) "
            "ON CONFLICT (trip_id, kind) DO UPDATE SET columns = excluded.columns",
            (trip_id, kind, Jsonb([column.model_dump(mode="json") for column in columns])),
        )
    else:
        conn.execute("DELETE FROM trip_builtin_columns WHERE trip_id = %s AND kind = %s", (trip_id, kind))


def _change_columns(
    conn: Connection[DictRow], trip_id: UUID, kind: str, section_id: UUID | None,
    previous: list[ItineraryColumn], columns: list[ItineraryColumn], confirmed: list[UUID],
) -> None:
    before = {column.id: column for column in previous}
    after = {column.id: column for column in columns}
    removed = before.keys() - after.keys()
    if removed != set(confirmed) or len(removed) != len(confirmed):
        raise InvalidWorkspace("Confirm removal of the specified columns and their values.")
    expense = kind == "expense"
    scope = (trip_id, kind, section_id)
    for key in before.keys() & after.keys():
        if before[key].kind != after[key].kind:
            raise InvalidWorkspace("Add a new column to change its type.")
        if before[key].kind != "select" or set(before[key].options) <= set(after[key].options):
            continue
        still_used = conn.execute(
            "SELECT 1 FROM trip_expenses WHERE trip_id = %s AND values_json ? %s "
            "AND NOT (values_json ->> %s = ANY(%s)) LIMIT 1"
            if expense else
            "SELECT 1 FROM trip_section_entries WHERE trip_id = %s AND kind = %s "
            "AND section_id IS NOT DISTINCT FROM %s "
            "AND values_json ? %s AND NOT (values_json ->> %s = ANY(%s)) LIMIT 1",
            (trip_id, str(key), str(key), after[key].options) if expense else (*scope, str(key), str(key), after[key].options),
        ).fetchone()
        if still_used:
            raise InvalidWorkspace("A row still uses that option. Update its value first.")
    if removed:
        keys = [str(item) for item in removed]
        if expense:
            conn.execute(
                "UPDATE trip_expenses SET values_json = values_json - %s::text[] "
                "WHERE trip_id = %s AND values_json ?| %s::text[]",
                (keys, trip_id, keys),
            )
        else:
            conn.execute(
                "UPDATE trip_section_entries SET values_json = values_json - %s::text[] "
                "WHERE trip_id = %s AND kind = %s AND section_id IS NOT DISTINCT FROM %s "
                "AND values_json ?| %s::text[]",
                (keys, *scope, keys),
            )
