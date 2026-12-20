"""Poll persistence. All write helpers are called under the shared trip-row lock."""
from collections import defaultdict
from uuid import UUID, uuid4

from psycopg import Connection
from psycopg.rows import DictRow

from ..models.polls import Poll, PollEdit, PollMember, PollOption


class InvalidPoll(Exception):
    """The requested operation is incompatible with current poll state."""


class DuplicateBallot(Exception):
    """That member has already cast the poll's one allowed ballot."""


def load_polls(conn: Connection[DictRow], trip: UUID, account: UUID | None) -> list[Poll]:
    options: dict[UUID, list[PollOption]] = defaultdict(list)
    for row in conn.execute(
        """SELECT o.poll_id, o.id, o.name FROM trip_poll_options o
           JOIN trip_polls p ON p.id = o.poll_id
           WHERE p.trip_id = %s ORDER BY o.position""", (trip,),
    ).fetchall():
        options[row.pop("poll_id")].append(PollOption.model_validate(row))

    members: dict[UUID, list[PollMember]] = defaultdict(list)
    own_handles: dict[UUID, UUID] = {}
    for row in conn.execute(
        """SELECT m.poll_id, m.id, m.role, m.option_id, (m.account_id = %s) AS is_mine
           FROM trip_poll_members m JOIN trip_polls p ON p.id = m.poll_id
           WHERE p.trip_id = %s ORDER BY (m.role != 'owner'), m.position""", (account, trip),
    ).fetchall():
        poll = row.pop("poll_id")
        if row.pop("is_mine"):
            own_handles[poll] = row["id"]
        members[poll].append(PollMember.model_validate(row))

    return [
        Poll(**row, options=options[row["id"]], members=members[row["id"]],
             my_member_id=own_handles.get(row["id"]))
        for row in conn.execute(
            "SELECT id, title, category, completed, options_locked FROM trip_polls WHERE trip_id = %s ORDER BY position",
            (trip,),
        ).fetchall()
    ]


def _recalculate(conn: Connection[DictRow], poll: UUID) -> None:
    conn.execute(
        """UPDATE trip_polls SET completed =
             EXISTS (SELECT 1 FROM trip_poll_members WHERE poll_id = %(poll)s)
             AND NOT EXISTS (SELECT 1 FROM trip_poll_members WHERE poll_id = %(poll)s AND option_id IS NULL)
           WHERE id = %(poll)s""", {"poll": poll},
    )


def _sync_members(conn: Connection[DictRow], trip: UUID, poll: UUID) -> bool:
    eligible = conn.execute(
        """
        SELECT t.owner_id AS account_id, 'owner' AS role FROM trips t
        WHERE t.id = %(trip)s AND t.owner_id IS NOT NULL
        UNION ALL
        SELECT g.user_id AS account_id, 'editor' AS role FROM trip_editor_grants g
        JOIN trips t ON t.id = g.trip_id
        WHERE g.trip_id = %(trip)s AND g.user_id IS NOT NULL AND g.user_id <> t.owner_id
        """, {"trip": trip},
    ).fetchall()
    existing = conn.execute(
        "SELECT account_id FROM trip_poll_members WHERE poll_id = %s", (poll,),
    ).fetchall()
    before = {row["account_id"] for row in existing}
    after = {row["account_id"] for row in eligible}
    lost, gained = before - after, after - before
    if lost:
        conn.execute(
            "DELETE FROM trip_poll_members WHERE poll_id = %s AND account_id = ANY(%s::uuid[])",
            (poll, list(lost)),
        )
    if gained:
        with conn.cursor() as cursor:
            cursor.executemany(
                "INSERT INTO trip_poll_members (id, poll_id, account_id, role) VALUES (%s, %s, %s, %s)",
                [(uuid4(), poll, row["account_id"], row["role"]) for row in eligible if row["account_id"] in gained],
            )
    _recalculate(conn, poll)
    return bool(lost or gained)


def sync_incomplete(conn: Connection[DictRow], trip: UUID) -> bool:
    """Completed polls freeze membership and ballots until an explicit owner reset."""
    changed = False
    for row in conn.execute(
        "SELECT id FROM trip_polls WHERE trip_id = %s AND NOT completed ORDER BY position", (trip,),
    ).fetchall():
        changed = _sync_members(conn, trip, row["id"]) or changed
    return changed


def _save_options(conn: Connection[DictRow], poll: UUID, options: list[PollOption]) -> None:
    with conn.cursor() as cursor:
        cursor.executemany(
            "INSERT INTO trip_poll_options (poll_id, id, position, name) VALUES (%s, %s, %s, %s)",
            [(poll, option.id, position, option.name) for position, option in enumerate(options)],
        )


def write_poll(conn: Connection[DictRow], trip: UUID, poll: UUID, draft: PollEdit, *, edit: bool) -> bool:
    if not edit:
        conn.execute(
            "INSERT INTO trip_polls (id, trip_id, title, category) VALUES (%s, %s, %s, %s)",
            (poll, trip, draft.title, draft.category),
        )
        _save_options(conn, poll, draft.options)
        _sync_members(conn, trip, poll)
        return True

    current = conn.execute(
        "SELECT category, options_locked FROM trip_polls WHERE id = %s AND trip_id = %s", (poll, trip),
    ).fetchone()
    if current is None:
        return False
    before = [PollOption.model_validate(row) for row in conn.execute(
        "SELECT id, name FROM trip_poll_options WHERE poll_id = %s ORDER BY position", (poll,),
    ).fetchall()]
    if current["options_locked"] and (current["category"] != draft.category or before != draft.options):
        raise InvalidPoll("Category and options are locked after the first ballot.")
    conn.execute("UPDATE trip_polls SET title = %s, category = %s WHERE id = %s",
                 (draft.title, draft.category, poll))
    if before != draft.options:
        conn.execute("DELETE FROM trip_poll_options WHERE poll_id = %s", (poll,))
        _save_options(conn, poll, draft.options)
    return True


def remove_poll(conn: Connection[DictRow], trip: UUID, poll: UUID) -> bool:
    return conn.execute("DELETE FROM trip_polls WHERE id = %s AND trip_id = %s",
                        (poll, trip)).rowcount == 1


def cast_ballot(conn: Connection[DictRow], trip: UUID, poll: UUID, account: UUID, option: UUID) -> bool:
    current = conn.execute(
        "SELECT completed FROM trip_polls WHERE id = %s AND trip_id = %s", (poll, trip),
    ).fetchone()
    if current is None:
        return False
    member = conn.execute(
        "SELECT id, option_id FROM trip_poll_members WHERE poll_id = %s AND account_id = %s", (poll, account),
    ).fetchone()
    if member is None:
        raise InvalidPoll("Only a current poll member can vote.")
    if member["option_id"] is not None:
        raise DuplicateBallot("This member already voted.")
    if current["completed"]:
        raise InvalidPoll("This poll is complete.")
    if not conn.execute("SELECT 1 FROM trip_poll_options WHERE poll_id = %s AND id = %s", (poll, option)).fetchone():
        raise InvalidPoll("Choose an option from this poll.")
    conn.execute("UPDATE trip_poll_members SET option_id = %s WHERE id = %s", (option, member["id"]))
    conn.execute("UPDATE trip_polls SET options_locked = TRUE WHERE id = %s", (poll,))
    _recalculate(conn, poll)
    return True


def reset_ballot(conn: Connection[DictRow], trip: UUID, poll: UUID, member: UUID) -> bool:
    if not conn.execute("SELECT 1 FROM trip_polls WHERE id = %s AND trip_id = %s", (poll, trip)).fetchone():
        return False
    changed = conn.execute(
        "UPDATE trip_poll_members SET option_id = NULL WHERE id = %s AND poll_id = %s AND option_id IS NOT NULL",
        (member, poll),
    ).rowcount
    if not changed:
        raise InvalidPoll("That member has no ballot to reset.")
    # Reset deliberately reopens a completed poll using today's verified membership.
    _sync_members(conn, trip, poll)
    return True
