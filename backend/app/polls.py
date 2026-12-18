"""Trip-scoped polls; all mutations share the trip lock and revision."""
from contextlib import closing
from uuid import UUID, uuid4
from .store import Forbidden, RevisionConflict, TripNotFound, _uuid

CATEGORIES = {'activity', 'hotel', 'transit', 'rentalVehicles'}


def _id(value):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError('Invalid identity') from None


def _text(value):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= 120:
        raise ValueError('Invalid poll text')
    return value.strip()


def validate_poll_input(content):
    if not isinstance(content, dict):
        raise ValueError('Invalid poll')
    title = _text(content.get('title'))
    category = content.get('category')
    if category not in CATEGORIES:
        raise ValueError('Invalid category')
    options = content.get('options')
    if not isinstance(options, list) or not 2 <= len(options) <= 100:
        raise ValueError('Invalid options')
    cleaned = []
    for item in options:
        if not isinstance(item, dict):
            raise ValueError('Invalid option')
        cleaned.append({'id': _id(item.get('id')), 'name': _text(item.get('name'))})
    if len({item['id'] for item in cleaned}) != len(cleaned) or len({item['name'].casefold() for item in cleaned}) != len(cleaned):
        raise ValueError('Duplicate options')
    return {'title': title, 'category': category, 'options': cleaned}


def completion(member_count, vote_count):
    return member_count > 0 and vote_count == member_count


def available(cur):
    cur.execute("SELECT to_regclass('trip_plan.polls') IS NOT NULL")
    return cur.fetchone()[0]


def snapshot(cur, trip_id, show_email):
    if not available(cur):
        return []
    cur.execute('SELECT id,title,category,completed,options_locked FROM trip_plan.polls WHERE trip_id=%s ORDER BY created_at,id', (trip_id,))
    result = []
    for pid, title, category, done, locked in cur.fetchall():
        cur.execute('SELECT id,name FROM trip_plan.poll_options WHERE poll_id=%s ORDER BY position', (pid,))
        options = [{'id': str(oid), 'name': name} for oid, name in cur.fetchall()]
        cur.execute('SELECT m.user_id,m.name,m.email,b.option_id FROM trip_plan.poll_members m LEFT JOIN trip_plan.poll_ballots b ON b.poll_id=m.poll_id AND b.user_id=m.user_id WHERE m.poll_id=%s ORDER BY m.position', (pid,))
        members = []
        for mid, name, email, option in cur.fetchall():
            member = {'id': str(mid), 'name': name, 'optionId': str(option) if option else None}
            if show_email: member['email'] = email
            members.append(member)
        result.append({'id': str(pid), 'title': title, 'category': category, 'completed': done, 'optionsLocked': locked, 'options': options, 'members': members})
    return result


def sync_members(cur, trip_id, poll_id):
    # Poll members are authenticated trip accounts, never the trip's people list.
    # Snapshots intentionally survive later account/access removal on completed polls.
    cur.execute('SET CONSTRAINTS ALL DEFERRED')
    cur.execute("""DELETE FROM trip_plan.poll_members m WHERE m.poll_id=%s AND NOT (
        EXISTS (SELECT 1 FROM trip_plan.trips t WHERE t.id=%s AND t.owner_id=m.user_id)
        OR EXISTS (SELECT 1 FROM trip_plan.trip_editors e JOIN auth.users u ON u.id=e.user_id
                   WHERE e.trip_id=%s AND e.user_id=m.user_id AND u.email_confirmed_at IS NOT NULL))""", (poll_id, trip_id, trip_id))
    cur.execute("""INSERT INTO trip_plan.poll_members(poll_id,user_id,name,email,position)
        SELECT %s,u.id,left(COALESCE(NULLIF(btrim(u.raw_user_meta_data->>'display_name'),''),'Thành viên'),120),
               u.email, row_number() OVER (ORDER BY CASE WHEN u.id=t.owner_id THEN 0 ELSE 1 END, lower(u.email), u.id)-1
        FROM trip_plan.trips t JOIN auth.users u ON u.id=t.owner_id OR EXISTS
          (SELECT 1 FROM trip_plan.trip_editors e WHERE e.trip_id=t.id AND e.user_id=u.id AND u.email_confirmed_at IS NOT NULL)
        WHERE t.id=%s
        ON CONFLICT (poll_id,user_id) DO UPDATE SET name=EXCLUDED.name,email=EXCLUDED.email,position=EXCLUDED.position""", (poll_id, trip_id))
    recalculate(cur, poll_id)


def recalculate(cur, poll_id):
    cur.execute('''UPDATE trip_plan.polls SET completed =
        EXISTS (SELECT 1 FROM trip_plan.poll_members WHERE poll_id=%s)
        AND NOT EXISTS (SELECT 1 FROM trip_plan.poll_members m WHERE m.poll_id=%s
        AND NOT EXISTS (SELECT 1 FROM trip_plan.poll_ballots b WHERE b.poll_id=m.poll_id AND b.user_id=m.user_id)) WHERE id=%s''', (poll_id, poll_id, poll_id))


def sync_incomplete(cur, trip_id):
    if not available(cur):
        return
    cur.execute('SELECT id FROM trip_plan.polls WHERE trip_id=%s AND NOT completed ORDER BY id', (trip_id,))
    for (poll_id,) in cur.fetchall():
        sync_members(cur, trip_id, poll_id)


def mutate(store, operation, trip_id, user_id, revision=None, poll_id=None, body=None, member_id=None, view_key=None):
    trip_id = _uuid(trip_id)
    user_id = _uuid(user_id) if user_id is not None else None
    poll_id = _id(poll_id) if poll_id is not None else None
    with closing(store._connect()) as conn, conn.transaction(), conn.cursor() as cur:
        row, role = store._locked_trip(cur, trip_id, user_id, view_key, write=True)
        if operation == 'reset' and str(row[0]) != str(user_id):
            raise Forbidden()
        if operation == 'vote':
            if user_id is None:
                raise Forbidden()
            cur.execute('SELECT 1 FROM trip_plan.trip_editors WHERE trip_id=%s AND user_id=%s', (trip_id, user_id))
            granted = cur.fetchone() is not None
            if str(row[0]) != str(user_id) and not granted:
                raise Forbidden()
        if operation != 'vote' and role not in ('owner', 'editor'):
            raise Forbidden()
        if operation != 'vote' and row[3] != revision:
            raise RevisionConflict()
        if not available(cur):
            raise ValueError('Poll storage is not available')
        current = None
        if poll_id:
            cur.execute('SELECT title,category,completed,options_locked FROM trip_plan.polls WHERE trip_id=%s AND id=%s', (trip_id, poll_id))
            current = cur.fetchone()
            if current is None:
                raise TripNotFound()
        if operation == 'create':
            data = validate_poll_input(body)
            poll_id = str(uuid4())
            cur.execute('INSERT INTO trip_plan.polls(id,trip_id,title,category) VALUES (%s,%s,%s,%s)', (poll_id, trip_id, data['title'], data['category']))
            for pos, opt in enumerate(data['options']):
                cur.execute('INSERT INTO trip_plan.poll_options(id,poll_id,position,name) VALUES (%s,%s,%s,%s)', (opt['id'], poll_id, pos, opt['name']))
            sync_members(cur, trip_id, poll_id)
        elif operation == 'update':
            if not isinstance(body, dict): raise ValueError('Invalid poll')
            cur.execute('SELECT id,name FROM trip_plan.poll_options WHERE poll_id=%s ORDER BY position', (poll_id,))
            existing = [{'id': str(oid), 'name': name} for oid, name in cur.fetchall()]
            data = validate_poll_input({'title': body.get('title', current[0]), 'category': body.get('category', current[1]), 'options': body.get('options', existing)})
            if current[3] and (data['category'] != current[1] or data['options'] != existing):
                raise ValueError('Poll options are locked')
            cur.execute('UPDATE trip_plan.polls SET title=%s,category=%s WHERE id=%s', (data['title'], data['category'], poll_id))
            if data['options'] != existing:
                cur.execute('DELETE FROM trip_plan.poll_options WHERE poll_id=%s', (poll_id,))
                for pos, opt in enumerate(data['options']):
                    cur.execute('INSERT INTO trip_plan.poll_options(id,poll_id,position,name) VALUES (%s,%s,%s,%s)', (opt['id'], poll_id, pos, opt['name']))
        elif operation == 'delete':
            cur.execute('DELETE FROM trip_plan.polls WHERE trip_id=%s AND id=%s', (trip_id, poll_id))
        elif operation == 'vote':
            if not isinstance(body, dict) or set(body) != {'optionId'}: raise ValueError('Invalid ballot')
            member, option = str(user_id), _id(body.get('optionId'))
            cur.execute('SELECT 1 FROM trip_plan.poll_members WHERE poll_id=%s AND user_id=%s', (poll_id, member))
            if cur.fetchone() is None: raise ValueError('Invalid member')
            cur.execute('SELECT 1 FROM trip_plan.poll_options WHERE poll_id=%s AND id=%s', (poll_id, option))
            if cur.fetchone() is None: raise ValueError('Invalid option')
            cur.execute('SELECT 1 FROM trip_plan.poll_ballots WHERE poll_id=%s AND user_id=%s', (poll_id, member))
            if cur.fetchone() is not None: raise RevisionConflict()
            cur.execute('INSERT INTO trip_plan.poll_ballots(poll_id,user_id,option_id) VALUES (%s,%s,%s)', (poll_id, member, option))
            cur.execute('UPDATE trip_plan.polls SET options_locked=true WHERE id=%s', (poll_id,))
            recalculate(cur, poll_id)
        elif operation == 'reset':
            member = _id(member_id)
            cur.execute('DELETE FROM trip_plan.poll_ballots WHERE poll_id=%s AND user_id=%s', (poll_id, member))
            if cur.rowcount == 0: raise ValueError('Ballot does not exist')
            cur.execute('UPDATE trip_plan.polls SET completed=false WHERE id=%s', (poll_id,))
            sync_members(cur, trip_id, poll_id)
        else:
            raise ValueError('Invalid operation')
        cur.execute('SELECT trip_plan.claim_trip_revision(%s,%s)', (trip_id, row[3]))
        next_revision = cur.fetchone()[0]
        return store._snapshot(cur, trip_id, (row[0], row[1], row[2], next_revision), role, user_id)
