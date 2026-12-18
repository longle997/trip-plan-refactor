"""Owner-managed editor grants; pending grants bind only to verified identities."""
from contextlib import closing
from uuid import NAMESPACE_URL, uuid5

from .store import Forbidden, RevisionConflict, TripStore, _uuid


class InvalidMember(Exception):
    """The requested membership operation is invalid or ambiguous."""


def _add_editor_person(cur, trip_id, user_id, email):
    # A stable identity prevents duplicate participants on repeated grants.
    person_id = uuid5(NAMESPACE_URL, f'tripplan-person:{trip_id}:{user_id}')
    cur.execute('''WITH new_link AS (
        INSERT INTO trip_plan.editor_people (trip_id, email, person_id) VALUES (%s, %s, %s)
        ON CONFLICT (trip_id, email) DO NOTHING RETURNING person_id
        ) INSERT INTO trip_plan.people (id, trip_id, position, name, phone, custom_values)
        SELECT new_link.person_id, %s,
            COALESCE((SELECT max(position) + 1 FROM trip_plan.people WHERE trip_id = %s), 0),
            left(COALESCE(NULLIF(btrim(u.raw_user_meta_data->>'display_name'), ''), 'Thành viên'), 120), '', '{}'::jsonb
        FROM auth.users u CROSS JOIN new_link WHERE u.id = %s
        ON CONFLICT (id) DO NOTHING''', (trip_id, email, person_id, trip_id, trip_id, user_id))


def _email(value):
    if not isinstance(value, str):
        raise InvalidMember()
    value = value.strip().lower()
    if not 3 <= len(value) <= 254 or value.count('@') != 1 or any(c.isspace() for c in value):
        raise InvalidMember()
    local, domain = value.split('@')
    if not local or not domain:
        raise InvalidMember()
    return value


def update_membership(store, trip_id, user_id, revision, email, remove=False, person_id=None):
    """Owner grants/revokes an email; unverified addresses remain pending.

    ``user_id`` must be derived from a validated Supabase access token. The trip
    lock precedes authorization and is held through the revision claim and write.
    """
    trip_id = _uuid(trip_id)
    user_id = _uuid(user_id)
    email = _email(email)
    if not isinstance(remove, bool):
        raise InvalidMember()
    with closing(store._connect()) as conn, conn.transaction():
        with conn.cursor() as cur:
            row, role = store._locked_trip(cur, trip_id, user_id, write=True)
            if role != 'owner':
                raise Forbidden()
            if row[3] != revision:
                raise RevisionConflict()
            if person_id is not None:
                if remove:
                    raise InvalidMember()
                person_id = _uuid(person_id)
                cur.execute('''SELECT 1 FROM trip_plan.people p WHERE p.trip_id = %s AND p.id = %s
                    AND NOT EXISTS (SELECT 1 FROM trip_plan.editor_people m
                        WHERE m.trip_id = p.trip_id AND ((m.person_id = p.id AND m.email <> %s)
                            OR (m.email = %s AND m.person_id <> p.id)))''', (trip_id, person_id, email, email))
                if not cur.fetchone():
                    raise InvalidMember()
                cur.execute('''INSERT INTO trip_plan.editor_people (trip_id, email, person_id) VALUES (%s, %s, %s)
                    ON CONFLICT (trip_id, email) DO UPDATE SET person_id = excluded.person_id''', (trip_id, email, person_id))
            cur.execute('SELECT id, email_confirmed_at IS NOT NULL FROM auth.users WHERE lower(email) = %s LIMIT 2', (email,))
            matches = cur.fetchall()
            if len(matches) > 1:
                raise InvalidMember()
            member_id, verified = matches[0] if matches else (None, False)
            if member_id is not None and str(member_id) == str(row[0]):
                raise InvalidMember()
            if remove:
                cur.execute('DELETE FROM trip_plan.pending_editors WHERE trip_id = %s AND email = %s', (trip_id, email))
                cur.execute('DELETE FROM trip_plan.editor_people WHERE trip_id = %s AND email = %s', (trip_id, email))
                if member_id is not None:
                    cur.execute('DELETE FROM trip_plan.trip_editors WHERE trip_id = %s AND user_id = %s', (trip_id, member_id))
                    cur.execute('DELETE FROM trip_plan.hotel_votes WHERE trip_id = %s AND voter_id = %s', (trip_id, member_id))
            elif member_id is not None and verified:
                cur.execute('DELETE FROM trip_plan.pending_editors WHERE trip_id = %s AND email = %s', (trip_id, email))
                cur.execute('INSERT INTO trip_plan.trip_editors (trip_id, user_id) VALUES (%s, %s) ON CONFLICT DO NOTHING', (trip_id, member_id))
                _add_editor_person(cur, trip_id, member_id, email)
            else:
                cur.execute('INSERT INTO trip_plan.pending_editors (trip_id, email) VALUES (%s, %s) ON CONFLICT DO NOTHING', (trip_id, email))
            from .polls import sync_incomplete
            sync_incomplete(cur, trip_id)
            cur.execute('SELECT trip_plan.claim_trip_revision(%s, %s)', (trip_id, revision))
            next_revision = cur.fetchone()[0]
            return store._snapshot(cur, trip_id, (*row[:3], next_revision), 'owner', user_id)


def activate_pending(connect, trip_id, verified_user_id):
    """Bind a pending grant to a validated user with a confirmed matching email.

    Only call after server-side validation of the user's Supabase access token.
    Never accept an email or identity claim supplied by the client here.
    """
    trip_id, user_id = _uuid(trip_id), _uuid(verified_user_id)
    with closing(connect()) as conn, conn.transaction():
        with conn.cursor() as cur:
            cur.execute('SELECT owner_id, revision FROM trip_plan.trips WHERE id = %s FOR UPDATE', (trip_id,))
            row = cur.fetchone()
            if row is None or str(row[0]) == str(user_id):
                return False
            cur.execute('''SELECT p.email FROM trip_plan.pending_editors p
                JOIN auth.users u ON lower(u.email) = p.email
                WHERE p.trip_id = %s AND u.id = %s AND u.email_confirmed_at IS NOT NULL
                AND (SELECT count(*) FROM auth.users candidate
                     WHERE lower(candidate.email) = p.email AND candidate.email_confirmed_at IS NOT NULL) = 1
                FOR UPDATE OF p FOR SHARE OF u''', (trip_id, user_id))
            match = cur.fetchone()
            if match is None:
                return False
            cur.execute('INSERT INTO trip_plan.trip_editors (trip_id, user_id) VALUES (%s, %s) ON CONFLICT DO NOTHING', (trip_id, user_id))
            _add_editor_person(cur, trip_id, user_id, match[0])
            cur.execute('DELETE FROM trip_plan.pending_editors WHERE trip_id = %s AND email = %s', (trip_id, match[0]))
            from .polls import sync_incomplete
            sync_incomplete(cur, trip_id)
            cur.execute('SELECT trip_plan.claim_trip_revision(%s, %s)', (trip_id, row[1]))
            return True
