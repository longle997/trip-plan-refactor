"""Validation and atomic updates for one trip's itinerary columns."""
import re
from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from ..models.itinerary import ItineraryColumn, ItineraryColumnsEdit


class InvalidColumn(Exception):
    """The requested definition or value would make the itinerary invalid."""


def load_columns(conn: Connection[DictRow], trip_id: UUID) -> list[ItineraryColumn]:
    rows = conn.execute("SELECT itinerary_columns FROM trips WHERE id = %s", (trip_id,)).fetchone()
    return [ItineraryColumn.model_validate(item) for item in rows["itinerary_columns"]]


def check_values(columns: list[ItineraryColumn], values: dict[UUID, str]) -> dict[UUID, str]:
    by_id = {column.id: column for column in columns}
    clean: dict[UUID, str] = {}
    for key, value in values.items():
        column = by_id.get(key)
        if column is None:
            raise InvalidColumn("That itinerary column does not exist.")
        if not value:
            continue
        if column.kind == "time" and not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value):
            raise InvalidColumn("Use a valid clock time for that column.")
        if column.kind == "select" and value not in column.options:
            raise InvalidColumn("Choose an available option for that column.")
        clean[key] = value
    return clean


def replace_columns(conn: Connection[DictRow], trip_id: UUID, edit: ItineraryColumnsEdit) -> None:
    """Caller holds the trip's authorization and revision lock."""
    before = {column.id: column for column in load_columns(conn, trip_id)}
    after = {column.id: column for column in edit.columns}
    removed = before.keys() - after.keys()
    if removed != set(edit.confirm_removed_ids):
        raise InvalidColumn("Confirm removal of the specified columns and their values.")
    if any(before[key].kind != after[key].kind for key in before.keys() & after.keys()):
        raise InvalidColumn("Add a new column to change a column's type.")
    for key in before.keys() & after.keys():
        if before[key].kind != "select" or set(before[key].options) <= set(after[key].options):
            continue
        in_use = conn.execute(
            "SELECT 1 FROM activities WHERE trip_id = %s "
            "AND custom_values ? %s AND NOT (custom_values ->> %s = ANY(%s)) LIMIT 1",
            (trip_id, str(key), str(key), after[key].options),
        ).fetchone()
        if in_use:
            raise InvalidColumn("An activity still uses that option. Update the activity first.")
    if removed:
        conn.execute(
            "UPDATE activities SET custom_values = custom_values - %s::text[] "
            "WHERE trip_id = %s AND custom_values ?| %s::text[]",
            ([str(key) for key in removed], trip_id, [str(key) for key in removed]),
        )
    conn.execute(
        "UPDATE trips SET itinerary_columns = %s, revision = revision + 1 WHERE id = %s",
        (Jsonb([column.model_dump(mode="json") for column in edit.columns]), trip_id),
    )
