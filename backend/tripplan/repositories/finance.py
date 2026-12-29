"""Finance reads and writes scoped to an authorized trip transaction."""
from collections import defaultdict
from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from ..models.finance import Contribution, ContributionEdit, Expense, ExpenseEdit, FinanceLedger, Fund
from ..models.workspace_values import InvalidWorkspace
from .itinerary_columns import check_values
from .workspace import load_builtin_columns


class InvalidFinance(Exception):
    """The finance mutation violates an amount, identity, or link rule."""


FinanceSnapshot = tuple[FinanceLedger, dict[UUID, str]]


def load_ledger(conn: Connection[DictRow], trip: UUID) -> FinanceSnapshot:
    participant_ids: dict[UUID, list[UUID]] = defaultdict(list)
    participant_names: dict[UUID, str] = {}
    for row in conn.execute(
        """
        SELECT p.expense_id, p.member_id, m.name FROM trip_expense_participants p
        JOIN trip_members m ON m.trip_id = p.trip_id AND m.id = p.member_id
        WHERE p.trip_id = %s ORDER BY p.member_id
        """, (trip,),
    ).fetchall():
        participant_ids[row["expense_id"]].append(row["member_id"])
        participant_names[row["member_id"]] = row["name"]
    expenses = [Expense.model_validate({
        **row, "amount": str(int(row["amount"])), "participant_ids": participant_ids[row["id"]],
    }) for row in conn.execute(
        """
        SELECT e.id, e.title, e.amount, e.date, e.time, e.payer_id, m.name AS payer_name, e.split_mode, e.notes, e.activity_id,
               e.values_json AS values
        FROM trip_expenses e JOIN trip_members m ON m.trip_id = e.trip_id AND m.id = e.payer_id
        WHERE e.trip_id = %s ORDER BY e.position
        """, (trip,),
    ).fetchall()]
    contributions = [Contribution.model_validate({
        **row, "amount": str(int(row["amount"])),
    }) for row in conn.execute(
        """
        SELECT c.id, c.member_id, m.name AS member_name, c.kind, c.amount, c.date
        FROM trip_contributions c JOIN trip_members m ON m.trip_id = c.trip_id AND m.id = c.member_id
        WHERE c.trip_id = %s ORDER BY c.position
        """, (trip,),
    ).fetchall()]
    return FinanceLedger(expenses=expenses, fund=Fund(
        initial_amount=str(_initial_amount(conn, trip)), contributions=contributions,
    )), participant_names


def _initial_amount(conn: Connection[DictRow], trip: UUID) -> int:
    saved = conn.execute("SELECT initial_amount FROM trip_funds WHERE trip_id = %s", (trip,)).fetchone()
    return int(saved["initial_amount"]) if saved else 0


def _check_initial_attribution(conn: Connection[DictRow], trip: UUID, amount: int) -> None:
    attributed = conn.execute(
        "SELECT coalesce(sum(amount), 0) AS amount FROM trip_contributions WHERE trip_id = %s AND kind = 'initial'",
        (trip,),
    ).fetchone()
    if int(attributed["amount"]) > amount:
        raise InvalidFinance("Attributed initial contributions cannot exceed the initial fund.")


def update_fund(conn: Connection[DictRow], trip: UUID, amount: int) -> None:
    _check_initial_attribution(conn, trip, amount)
    if amount == 0:
        conn.execute("DELETE FROM trip_funds WHERE trip_id = %s", (trip,))
    else:
        conn.execute(
            "INSERT INTO trip_funds (trip_id, initial_amount) VALUES (%s, %s) "
            "ON CONFLICT (trip_id) DO UPDATE SET initial_amount = excluded.initial_amount",
            (trip, amount),
        )


def _require_active_members(conn: Connection[DictRow], trip: UUID, requested: set[UUID]) -> None:
    if not requested:
        return
    rows = conn.execute(
        "SELECT id FROM trip_members WHERE trip_id = %s AND active AND id = ANY(%s::uuid[])",
        (trip, list(requested)),
    ).fetchall()
    if {row["id"] for row in rows} != requested:
        raise InvalidFinance("New payer, participant and contribution identities must be active trip members.")


def write_expense(
    conn: Connection[DictRow], trip: UUID, expense: UUID, draft: ExpenseEdit, *, edit: bool,
) -> bool:
    require_active = set(draft.participant_ids)
    previous = None
    if edit:
        previous = conn.execute(
            "SELECT payer_id, activity_id, values_json FROM trip_expenses WHERE trip_id = %s AND id = %s",
            (trip, expense),
        ).fetchone()
        if previous is None:
            return False
        existing = conn.execute(
            "SELECT member_id FROM trip_expense_participants WHERE trip_id = %s AND expense_id = %s",
            (trip, expense),
        ).fetchall()
        require_active -= {row["member_id"] for row in existing}
    if previous is None or previous["payer_id"] != draft.payer_id:
        require_active.add(draft.payer_id)
    _require_active_members(conn, trip, require_active)

    activity = draft.activity_id
    if previous is not None and "activity_id" not in draft.model_fields_set:
        activity = previous["activity_id"]
    if activity is not None and not conn.execute(
        "SELECT 1 FROM activities WHERE trip_id = %s AND id = %s", (trip, activity),
    ).fetchone():
        raise InvalidFinance("The linked activity does not belong to this trip.")

    if "values" in draft.model_fields_set or previous is None:
        extra: dict[UUID, str] = {}
        for raw_id, value in draft.values.items():
            try:
                column_id = UUID(raw_id)
            except ValueError:
                raise InvalidWorkspace("That custom column does not exist.") from None
            if str(column_id) != raw_id:
                raise InvalidWorkspace("Use the exact custom column ID.")
            extra[column_id] = value.strip()
        columns = load_builtin_columns(conn, trip).get("expense", [])
        values = {str(key): value for key, value in check_values(columns, extra).items()}
    else:
        values = previous["values_json"] or {}
    data = (draft.title, int(draft.amount), draft.date, draft.time, draft.payer_id,
            draft.split_mode, draft.notes, activity, Jsonb(values))
    if edit:
        conn.execute(
            "UPDATE trip_expenses SET title = %s, amount = %s, date = %s, time = %s, payer_id = %s, "
            "split_mode = %s, notes = %s, activity_id = %s, values_json = %s WHERE trip_id = %s AND id = %s",
            (*data, trip, expense),
        )
        conn.execute(
            "DELETE FROM trip_expense_participants WHERE trip_id = %s AND expense_id = %s", (trip, expense),
        )
    else:
        conn.execute(
            "INSERT INTO trip_expenses (title, amount, date, time, payer_id, split_mode, notes, activity_id, values_json, trip_id, id) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (*data, trip, expense),
        )
    if draft.participant_ids:
        with conn.cursor() as cursor:
            cursor.executemany(
                "INSERT INTO trip_expense_participants (trip_id, expense_id, member_id) VALUES (%s, %s, %s)",
                [(trip, expense, member) for member in draft.participant_ids],
            )
    return True


def remove_expense(conn: Connection[DictRow], trip: UUID, expense: UUID) -> bool:
    return conn.execute("DELETE FROM trip_expenses WHERE trip_id = %s AND id = %s", (trip, expense)).rowcount == 1


def write_contribution(
    conn: Connection[DictRow], trip: UUID, contribution: UUID, draft: ContributionEdit, *, edit: bool,
) -> bool:
    existing = None
    if edit:
        existing = conn.execute(
            "SELECT member_id FROM trip_contributions WHERE trip_id = %s AND id = %s", (trip, contribution),
        ).fetchone()
        if existing is None:
            return False
    if existing is None or existing["member_id"] != draft.member_id:
        _require_active_members(conn, trip, {draft.member_id})
    data = (draft.member_id, draft.kind, int(draft.amount), draft.date, trip, contribution)
    if edit:
        conn.execute(
            "UPDATE trip_contributions SET member_id = %s, kind = %s, amount = %s, date = %s "
            "WHERE trip_id = %s AND id = %s", data,
        )
    else:
        conn.execute(
            "INSERT INTO trip_contributions (member_id, kind, amount, date, trip_id, id) VALUES (%s, %s, %s, %s, %s, %s)",
            data,
        )
    if draft.kind == "initial":
        _check_initial_attribution(conn, trip, _initial_amount(conn, trip))
    return True


def remove_contribution(conn: Connection[DictRow], trip: UUID, contribution: UUID) -> bool:
    return conn.execute("DELETE FROM trip_contributions WHERE trip_id = %s AND id = %s",
                        (trip, contribution)).rowcount == 1
