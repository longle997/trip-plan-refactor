"""PostgreSQL trip persistence and revision-checked full trip updates.

The connection factory must return a psycopg connection. SQL is parameterized;
all mutations lock the trip row before authorization and revision checks.
"""
from __future__ import annotations

from contextlib import closing
from datetime import date
from hashlib import sha256
from hmac import compare_digest
import secrets
from uuid import uuid4
from .settlement import validate_settlement, validate_fund_contributions, validate_member_replacement, validate_contribution_removals
from .trip_document import STANDARD_SECTIONS, image_id, money, optional_date, validate_document
from .trip_errors import Forbidden, RevisionConflict, TripNotFound
from .trip_errors import UnsupportedTripContent as UnsupportedTripContent
from .trip_identity import _uuid, record_id
from .trip_sections import replace_trip_sections
from .trip_snapshot import read_trip_snapshot


def open_connection(dsn):
    """Open Postgres without prepared statements.

    Supabase's transaction pooler raises DuplicatePreparedStatement when psycopg 3
    caches PREPARE names on backends that PgBouncer later reassigns.
    """
    import psycopg
    return psycopg.connect(dsn, prepare_threshold=None)


def _role(owner_id, editor_ids, token_hash, user_id, view_key, *, is_admin=False):
    """Return the caller's most privileged role, or None when inaccessible."""
    if user_id is not None and (is_admin or str(owner_id) == str(user_id)):
        return "owner"
    if user_id is not None and any(str(editor) == str(user_id) for editor in editor_ids):
        return "editor"
    if isinstance(view_key, str) and 0 < len(view_key) <= 512 and token_hash is not None:
        actual = sha256(view_key.encode("utf-8")).digest()
        if compare_digest(bytes(token_hash), actual):
            return "viewer"
    return None


class TripStore:
    def __init__(self, connect, asset_url=None):
        self._connect = connect
        self._asset_url = asset_url

    def list_trips(self, user_id):
        from .membership import activate_pending
        user_id = _uuid(user_id)
        with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
            cur.execute('''SELECT p.trip_id FROM trip_plan.pending_editors p
                JOIN auth.users u ON lower(u.email)=p.email
                WHERE u.id=%s AND u.email_confirmed_at IS NOT NULL
                AND (SELECT count(*) FROM auth.users c WHERE lower(c.email)=p.email AND c.email_confirmed_at IS NOT NULL)=1
                ORDER BY p.trip_id''', (user_id,))
            pending = [row[0] for row in cur.fetchall()]
        for trip_id in pending:
            activate_pending(self._connect, trip_id, user_id)
        with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
            cur.execute('''SELECT t.id, t.title, (SELECT d.day_date FROM trip_plan.days d WHERE d.trip_id=t.id ORDER BY d.position LIMIT 1),
                CASE WHEN t.owner_id=%s THEN 'owner' ELSE 'editor' END
                FROM trip_plan.trips t WHERE t.owner_id=%s OR EXISTS
                (SELECT 1 FROM trip_plan.trip_editors e WHERE e.trip_id=t.id AND e.user_id=%s)
                ORDER BY t.title, t.id''', (user_id, user_id, user_id))
            return {'trips': [{'id': str(i), 'title': title, 'date': date.isoformat() if date else '', 'role': role} for i, title, date, role in cur.fetchall()]}

    @classmethod
    def from_dsn(cls, dsn, asset_url=None):
        return cls(lambda: open_connection(dsn), asset_url)

    @staticmethod
    def _locked_trip(cursor, trip_id, user_id, view_key=None, *, write=False):
        # A common trip-row lock serializes membership changes, token rotation,
        # deletion and edits. Check the user's role only after acquiring the lock.
        cursor.execute(
            "SELECT owner_id, title, schedule_mode, revision FROM trip_plan.trips WHERE id = %s "
            + ("FOR UPDATE" if write else "FOR SHARE"), (trip_id,),
        )
        row = cursor.fetchone()
        if row is None:
            raise TripNotFound()
        cursor.execute("SELECT user_id FROM trip_plan.trip_editors WHERE trip_id = %s", (trip_id,))
        editors = [entry[0] for entry in cursor.fetchall()]
        cursor.execute("SELECT token_sha256 FROM trip_plan.view_links WHERE trip_id = %s", (trip_id,))
        token_row = cursor.fetchone()
        is_admin = False
        if user_id is not None and str(row[0]) != str(user_id):
            cursor.execute("SELECT EXISTS (SELECT 1 FROM trip_plan.global_admins WHERE user_id = %s)", (user_id,))
            is_admin = cursor.fetchone()[0]
        role = _role(row[0], editors, token_row[0] if token_row else None, user_id, view_key, is_admin=is_admin)
        if role is None:
            raise TripNotFound()
        return row, role

    def _snapshot(self, cursor, trip_id, row, role, viewer_id=None):
        return read_trip_snapshot(cursor, trip_id, row, role, viewer_id, asset_url=self._asset_url)

    def create_trip(self, user_id, title, mode, start_date=None):
        owner_id = _uuid(user_id)
        if not isinstance(title, str) or not 1 <= len(title.strip()) <= 100:
            raise ValueError("Invalid trip title")
        if mode not in ("parts", "hourly"):
            raise ValueError("Invalid schedule mode")
        if start_date:
            try:
                start_date = date.fromisoformat(start_date)
            except (TypeError, ValueError):
                raise ValueError("Invalid start date") from None
        else:
            start_date = None
        trip_id, day_id = uuid4(), uuid4()
        key = secrets.token_urlsafe(32)
        with closing(self._connect()) as conn, conn.transaction():
            with conn.cursor() as cur:
                cur.execute("INSERT INTO trip_plan.trips(id,owner_id,title,schedule_mode) VALUES (%s,%s,%s,%s) RETURNING revision", (trip_id, owner_id, title.strip(), mode))
                revision = cur.fetchone()[0]
                cur.execute("INSERT INTO trip_plan.view_links(trip_id,token_sha256) VALUES (%s,%s)", (trip_id, sha256(key.encode()).digest()))
                cur.execute("INSERT INTO trip_plan.days(id,trip_id,position,day_date) VALUES (%s,%s,0,%s)", (day_id, trip_id, start_date))
                for index, section in enumerate(STANDARD_SECTIONS):
                    cur.execute("INSERT INTO trip_plan.sections(trip_id,section_key,position) VALUES (%s,%s,%s)", (trip_id, section, index))
                result = self._snapshot(cur, trip_id, (owner_id, title.strip(), mode, revision), "owner")
                # Only creation/rotation may return the raw token, and only once.
                result["trip"]["shareKey"] = key
                return result

    def get_trip(self, trip_id, user_id=None, view_key=None):
        trip_id = _uuid(trip_id)
        with closing(self._connect()) as conn, conn.transaction():
            with conn.cursor() as cur:
                row, role = self._locked_trip(cur, trip_id, user_id, view_key)
                return self._snapshot(cur, trip_id, row, role, user_id)

    def verify_view_key(self, trip_id, view_key):
        """Validate only the share key, even if the caller is an owner."""
        trip_id = _uuid(trip_id)
        with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
            self._locked_trip(cur, trip_id, None, view_key)

    def rotate_share(self, trip_id, user_id, revision):
        trip_id = _uuid(trip_id)
        key = secrets.token_urlsafe(32)
        with closing(self._connect()) as conn, conn.transaction():
            with conn.cursor() as cur:
                row, role = self._locked_trip(cur, trip_id, user_id, write=True)
                if role != "owner":
                    raise Forbidden()
                if row[3] != revision:
                    raise RevisionConflict()
                # Snapshot first: an unsupported trip must not rotate the link
                # without returning the new key to the caller.
                result = self._snapshot(cur, trip_id, row, role)
                cur.execute("INSERT INTO trip_plan.view_links(trip_id,token_sha256) VALUES (%s,%s) ON CONFLICT (trip_id) DO UPDATE SET token_sha256=EXCLUDED.token_sha256, rotated_at=now()", (trip_id, sha256(key.encode()).digest()))
                cur.execute("SELECT trip_plan.claim_trip_revision(%s,%s)", (trip_id, revision))
                result["trip"]["revision"] = cur.fetchone()[0]
                result["trip"]["shareKey"] = key
                return result

    def save_trip(self, trip_id, user_id, revision, content):
        """Atomically replace trip content while preserving server-owned votes.

        Caller must authenticate user_id before entry. The trip lock is acquired
        before authorization, and every failure rolls back the whole transaction.
        """
        import json
        trip_id = _uuid(trip_id)
        document = validate_document(trip_id, content)
        title, mode = document.title, document.mode
        check_ins, food_places = document.check_ins, document.food_places

        with closing(self._connect()) as conn, conn.transaction():
            with conn.cursor() as cur:
                row, role = self._locked_trip(cur, trip_id, user_id, write=True)
                if role not in ('owner', 'editor'):
                    raise Forbidden()
                if row[3] != revision:
                    raise RevisionConflict()
                # Older clients do not send check-in locations; retain them by id.
                cur.execute('SELECT id,location FROM trip_plan.check_ins WHERE trip_id=%s', (trip_id,))
                old_checkin_locations = {str(cid): location for cid, location in cur.fetchall()}
                cur.execute('SELECT check_in_id,asset_id FROM trip_plan.check_in_photos WHERE trip_id=%s ORDER BY position', (trip_id,))
                old_checkin_photos = {}
                for checkin_id, asset_id in cur.fetchall():
                    old_checkin_photos.setdefault(str(checkin_id), []).append({'id': str(asset_id)})
                # Capture previously referenced objects, without touching pending uploads.
                cur.execute('''SELECT asset_id FROM trip_plan.trip_covers WHERE trip_id=%s
                    UNION SELECT receipt_asset_id FROM trip_plan.expenses WHERE trip_id=%s AND receipt_asset_id IS NOT NULL
                    UNION SELECT asset_id FROM trip_plan.hotel_photos WHERE trip_id=%s
                    UNION SELECT asset_id FROM trip_plan.food_place_photos WHERE trip_id=%s
                    UNION SELECT asset_id FROM trip_plan.check_in_photos WHERE trip_id=%s''', (trip_id, trip_id, trip_id, trip_id, trip_id))
                old_assets = {str(aid) for (aid,) in cur.fetchall()}
                cur.execute('SELECT id FROM trip_plan.assets WHERE trip_id=%s', (trip_id,))
                available_assets = {str(aid) for (aid,) in cur.fetchall()}
                cur.execute('SELECT initial_amount FROM trip_plan.funds WHERE trip_id=%s', (trip_id,))
                current_fund = cur.fetchone()
                cur.execute("SELECT to_regclass('trip_plan.trip_settlement') IS NOT NULL")
                settlement_available = cur.fetchone()[0]
                if settlement_available:
                    cur.execute('SELECT content FROM trip_plan.trip_settlement WHERE trip_id=%s', (trip_id,))
                    previous_settlement = cur.fetchone()
                else:
                    previous_settlement = None
                    if content.get('settlement') is not None:
                        raise ValueError('Settlement storage is not available; database migration is required')
                if previous_settlement:
                    cur.execute('SELECT id FROM trip_plan.people WHERE trip_id=%s', (trip_id,))
                    old_people = [str(item[0]) for item in cur.fetchall()]
                    cur.execute('SELECT id FROM trip_plan.expenses WHERE trip_id=%s', (trip_id,))
                    old_expenses = [str(item[0]) for item in cur.fetchall()]
                    validate_member_replacement(previous_settlement[0], old_people,
                                                [str(item.get('id')) for item in content['people'] if isinstance(item, dict)], old_expenses,
                                                [str(item.get('id')) for item in content['expenses'] if isinstance(item, dict)])
                settlement = validate_settlement(content.get('settlement'), previous_settlement[0] if previous_settlement else None,
                                                 [item.get('id') for item in content['expenses'] if isinstance(item, dict)],
                                                 [item.get('id') for item in content['people'] if isinstance(item, dict)])
                cur.execute('SELECT id,amount,contribution_date FROM trip_plan.fund_additions WHERE trip_id=%s ORDER BY position', (trip_id,))
                old_additions = [(str(aid), amount, added_date) for aid, amount, added_date in cur.fetchall()]
                fund = content.get('fund')
                if current_fund and not isinstance(fund, dict):
                    raise ValueError('Existing fund cannot be removed')
                if fund is not None:
                    if not isinstance(fund, dict) or not isinstance(fund.get('contributions'), list):
                        raise ValueError('Invalid fund')
                    initial = money(fund.get('initial'), True)
                    old_dates = {aid: added_date for aid, _, added_date in old_additions}
                    additions = [(record_id(item.get('id')), money(item.get('amount')), optional_date(item['date']) if 'date' in item else old_dates.get(record_id(item.get('id')))) for item in fund['contributions'] if isinstance(item, dict)]
                    if len(additions) != len(fund['contributions']):
                        raise ValueError('Existing fund additions cannot be removed or reordered')
                else:
                    additions = []
                validate_contribution_removals(previous_settlement[0] if previous_settlement else None, settlement,
                                               current_fund[0] if current_fund else 0, initial if fund is not None else 0,
                                               old_additions, additions)
                validate_fund_contributions(settlement, initial if fund is not None else 0, additions)
                referenced_assets = set()
                def image(value):
                    value = image_id(value)
                    if value:
                        if value not in available_assets:
                            raise ValueError('Image does not belong to trip')
                        referenced_assets.add(value)
                    return value
                # Validate image ownership before removing any associations.
                cover = image(content.get('coverImage'))
                for item in content['expenses']:
                    if not isinstance(item, dict): raise ValueError('Invalid expense')
                    image(item.get('bill'))
                for hotel in content['hotels']:
                    if not isinstance(hotel, dict) or not isinstance(hotel.get('photos', []), list): raise ValueError('Invalid hotel')
                    for photo in hotel.get('photos', []): image(photo)
                for place in food_places:
                    if not isinstance(place, dict) or not isinstance(place.get('photos', []), list): raise ValueError('Invalid food place')
                    for photo in place.get('photos', []): image(photo)
                for place in check_ins:
                    if not isinstance(place, dict): raise ValueError('Invalid check-in')
                    photos = place.get('photos', old_checkin_photos.get(record_id(place.get('id')), []))
                    if not isinstance(photos, list): raise ValueError('Invalid check-in photos')
                    for photo in photos: image(photo)
                cur.execute('SELECT id,expense_time FROM trip_plan.expenses WHERE trip_id=%s', (trip_id,))
                expense_times = {str(row_id): value for row_id, value in cur.fetchall()}
                cur.execute('SELECT id,name,arrival_date FROM trip_plan.transit WHERE trip_id=%s', (trip_id,))
                transit_existing = {str(row_id): (name, arrival_date.isoformat() if arrival_date else '') for row_id, name, arrival_date in cur.fetchall()}
                cur.execute('SELECT trip_plan.claim_trip_revision(%s,%s)', (trip_id, revision))
                next_revision = cur.fetchone()[0]
                cur.execute('UPDATE trip_plan.trips SET title=%s,schedule_mode=%s WHERE id=%s', (title, mode, trip_id))
                replace_trip_sections(
                    cur, trip_id, content, document, image=image, cover=cover, expense_times=expense_times,
                    transit_existing=transit_existing, old_checkin_locations=old_checkin_locations,
                    old_checkin_photos=old_checkin_photos,
                )
                if fund is not None and not current_fund:
                    cur.execute('INSERT INTO trip_plan.funds(trip_id,initial_amount) VALUES (%s,%s)', (trip_id,initial))
                elif fund is not None:
                    cur.execute('UPDATE trip_plan.funds SET initial_amount=%s WHERE trip_id=%s', (initial, trip_id))
                old_ids = {item[0] for item in old_additions}
                new_ids = {item[0] for item in additions}
                for aid in old_ids - new_ids:
                    cur.execute('DELETE FROM trip_plan.fund_additions WHERE trip_id=%s AND id=%s', (trip_id, aid))
                for pos, (aid, amount, added_date) in enumerate(additions):
                    if aid in old_ids:
                        cur.execute('UPDATE trip_plan.fund_additions SET position=%s,amount=%s,contribution_date=%s WHERE trip_id=%s AND id=%s', (pos, amount, added_date, trip_id, aid))
                    else:
                        cur.execute('INSERT INTO trip_plan.fund_additions(id,trip_id,position,amount,contribution_date) VALUES (%s,%s,%s,%s,%s)', (aid,trip_id,pos,amount,added_date))
                if settlement is not None:
                    cur.execute('INSERT INTO trip_plan.trip_settlement(trip_id,content) VALUES (%s,%s::jsonb) ON CONFLICT (trip_id) DO UPDATE SET content=excluded.content', (trip_id,json.dumps(settlement,ensure_ascii=False)))
                for aid in old_assets - referenced_assets:
                    cur.execute('DELETE FROM trip_plan.assets WHERE trip_id=%s AND id=%s', (trip_id,aid))
                return self._snapshot(cur, trip_id, (row[0],title,mode,next_revision),role,user_id)

    def delete_trip(self, trip_id, user_id, revision):
        trip_id = _uuid(trip_id)
        with closing(self._connect()) as conn, conn.transaction():
            with conn.cursor() as cur:
                row, role = self._locked_trip(cur, trip_id, user_id, write=True)
                if role != "owner":
                    raise Forbidden()
                if row[3] != revision:
                    raise RevisionConflict()
                # Break asset references before cascading trip deletion; the
                # asset trigger queues each object for storage cleanup.
                cur.execute("DELETE FROM trip_plan.hotel_photos WHERE trip_id=%s", (trip_id,))
                cur.execute("DELETE FROM trip_plan.food_place_photos WHERE trip_id=%s", (trip_id,))
                cur.execute("DELETE FROM trip_plan.check_in_photos WHERE trip_id=%s", (trip_id,))
                cur.execute("DELETE FROM trip_plan.trip_covers WHERE trip_id=%s", (trip_id,))
                cur.execute("DELETE FROM trip_plan.expenses WHERE trip_id=%s", (trip_id,))
                cur.execute("DELETE FROM trip_plan.trips WHERE id=%s", (trip_id,))
