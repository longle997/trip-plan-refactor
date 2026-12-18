"""Private image storage for the trusted backend.

Integration contract: the API must limit streamed request bodies to MAX_IMAGE_BYTES
before calling upload(), suppress authentication/ticket headers in logs, and use
read() only after verifying an optional user JWT. The frontend must fetch image
URLs with its auth/view headers and render object URLs rather than plain img URLs.
"""
from __future__ import annotations

import base64
from contextlib import closing
from hashlib import sha256
import hmac
import io
import json
import re
import time
from urllib.parse import quote, urlsplit
from uuid import UUID, uuid4
import warnings

import httpx
from PIL import Image, UnidentifiedImageError

from .store import Forbidden, TripNotFound, TripStore

MAX_IMAGE_BYTES = 4_500_000
MAX_STORED_IMAGE_BYTES = 8 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
UPLOAD_TICKET_SECONDS = 300
IMAGE_FORMATS = {'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WEBP', 'image/gif': 'GIF'}


class InvalidUpload(ValueError):
    """Invalid or expired upload request."""


class StorageUnavailable(Exception):
    """Storage or cleanup queue failed; never expose upstream response details."""


def _url(value):
    parsed = urlsplit(value)
    if parsed.username or parsed.password or parsed.query or parsed.fragment or not parsed.hostname:
        raise ValueError('Invalid service URL')
    if parsed.scheme != 'https' and not (parsed.scheme == 'http' and parsed.hostname in ('127.0.0.1', 'localhost', '::1')):
        raise ValueError('Service URL must use HTTPS except on localhost')
    return value.rstrip('/')


def _b64(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b'=').decode('ascii')


def _unb64(value):
    return base64.b64decode(value + '=' * (-len(value) % 4), altchars=b'-_', validate=True)


class StorageService:
    def __init__(self, connect, client: httpx.Client, *, supabase_url, service_key, bucket, api_url, ticket_secret, clock=time.time):
        self._connect, self._client = connect, client
        self._storage_url, self._api_url = _url(supabase_url), _url(api_url)
        if not service_key or not isinstance(ticket_secret, bytes) or len(ticket_secret) < 32:
            raise ValueError('Storage key and a 32-byte upload ticket secret are required')
        if not re.fullmatch(r'[a-z0-9][a-z0-9._-]{0,62}', bucket):
            raise ValueError('Invalid bucket')
        self._key, self._secret, self._bucket, self._clock = service_key, ticket_secret, bucket, clock

    @staticmethod
    def _ids(trip_id, user_id):
        try:
            return UUID(str(trip_id)), UUID(str(user_id))
        except (TypeError, ValueError, AttributeError):
            raise TripNotFound() from None

    def _issue_ticket(self, payload):
        encoded = _b64(json.dumps(payload, separators=(',', ':'), sort_keys=True).encode())
        return encoded + '.' + _b64(hmac.digest(self._secret, encoded.encode('ascii'), 'sha256'))

    def _ticket(self, token, trip_id, asset_id):
        try:
            if not isinstance(token, str) or len(token) > 4096: raise ValueError()
            payload, mac = token.split('.')
            if not hmac.compare_digest(_unb64(mac), hmac.digest(self._secret, payload.encode('ascii'), 'sha256')): raise ValueError()
            value = json.loads(_unb64(payload))
            if set(value) != {'trip', 'asset', 'user', 'name', 'type', 'size', 'exp'}: raise ValueError()
            if value['trip'] != str(trip_id) or value['asset'] != str(asset_id) or type(value['exp']) is not int or value['exp'] <= self._clock(): raise ValueError()
            UUID(value['user'])
            self._metadata(value['name'], value['type'], value['size'])
            return value
        except (ValueError, TypeError, KeyError, UnicodeError, json.JSONDecodeError):
            raise InvalidUpload('Invalid or expired upload ticket') from None

    @staticmethod
    def _metadata(name, mime, size):
        if not isinstance(name, str) or not name.strip() or len(name) > 255 or any(ord(c) < 32 or ord(c) == 127 for c in name):
            raise InvalidUpload('Invalid image name')
        if not isinstance(mime, str) or mime not in IMAGE_FORMATS or type(size) is not int or not 0 < size <= MAX_IMAGE_BYTES:
            raise InvalidUpload('Invalid image type or size')

    @staticmethod
    def _editor(cursor, trip_id, user_id):
        _, role = TripStore._locked_trip(cursor, trip_id, user_id, write=True)
        if role not in ('owner', 'editor'): raise Forbidden()

    def initialize(self, trip_id, user_id, name, mime, size):
        trip_id, user_id = self._ids(trip_id, user_id)
        self._metadata(name, mime, size)
        # Lock and recheck before minting a capability. Upload repeats the check.
        with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
            self._editor(cur, trip_id, user_id)
        asset_id = uuid4()
        ticket = self._issue_ticket({'trip': str(trip_id), 'asset': str(asset_id), 'user': str(user_id), 'name': name, 'type': mime, 'size': size, 'exp': int(self._clock()) + UPLOAD_TICKET_SECONDS})
        return {'id': str(asset_id), 'url': f'{self._api_url}/trips/{trip_id}/uploads/{asset_id}/data', 'headers': {'Content-Type': mime, 'X-Trip-Upload-Ticket': ticket}}

    @staticmethod
    def _verify_image(body, mime, size):
        if not isinstance(body, bytes) or len(body) != size or len(body) > MAX_IMAGE_BYTES:
            raise InvalidUpload('Image size does not match')
        try:
            with warnings.catch_warnings():
                warnings.simplefilter('error', Image.DecompressionBombWarning)
                with Image.open(io.BytesIO(body)) as image:
                    if image.format != IMAGE_FORMATS[mime] or image.width * image.height > MAX_IMAGE_PIXELS:
                        raise InvalidUpload('Image format or dimensions are invalid')
                    image.verify()
        except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError, Image.DecompressionBombWarning):
            raise InvalidUpload('Invalid image data') from None

    def _storage_path(self, key):
        return f'{self._storage_url}/storage/v1/object/{quote(self._bucket, safe="")}/{quote(key, safe="/")}'

    def _headers(self):
        headers = {'apikey': self._key}
        if not self._key.startswith('sb_secret_'):
            headers['Authorization'] = 'Bearer ' + self._key
        return headers

    def _queue_cleanup(self, key):
        try:
            with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
                cur.execute('INSERT INTO trip_plan.storage_cleanup_queue(object_key) VALUES (%s) ON CONFLICT (object_key) DO NOTHING', (key,))
        except Exception:
            # Caller must reconcile storage listings against asset/queue records.
            raise StorageUnavailable('Could not record upload cleanup') from None

    def upload(self, trip_id, asset_id, ticket, body):
        try: trip_id, asset_id = UUID(str(trip_id)), UUID(str(asset_id))
        except (TypeError, ValueError, AttributeError): raise InvalidUpload('Invalid upload') from None
        data = self._ticket(ticket, trip_id, asset_id)
        self._verify_image(body, data['type'], data['size'])
        user_id = UUID(data['user'])
        key = f'{trip_id}/{asset_id}'
        attempted = False
        try:
            with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
                self._editor(cur, trip_id, user_id)
                self._ticket(ticket, trip_id, asset_id)  # Recheck expiry after waiting for the trip lock.
                cur.execute('SELECT EXISTS (SELECT 1 FROM trip_plan.assets WHERE id=%s) OR EXISTS (SELECT 1 FROM trip_plan.storage_cleanup_queue WHERE object_key=%s)', (asset_id, key))
                if cur.fetchone()[0]: raise InvalidUpload('Upload already used')
                # The trip lock stays held until remote upload and metadata commit finish.
                attempted = True
                response = self._client.post(self._storage_path(key), headers={**self._headers(), 'Content-Type': data['type'], 'x-upsert': 'false'}, content=body, timeout=30, follow_redirects=False)
                if response.status_code not in (200, 201): raise StorageUnavailable('Image storage unavailable')
                cur.execute('INSERT INTO trip_plan.assets(id,trip_id,object_key,original_name,mime_type,size_bytes) VALUES (%s,%s,%s,%s,%s,%s)', (asset_id, trip_id, key, data['name'], data['type'], data['size']))
        except (httpx.HTTPError, StorageUnavailable):
            if attempted: self._queue_cleanup(key)
            raise StorageUnavailable('Image storage unavailable') from None
        except Exception:
            if attempted: self._queue_cleanup(key)
            raise
        return {'id': str(asset_id)}

    def complete(self, trip_id, asset_id, user_id):
        trip_id, user_id = self._ids(trip_id, user_id)
        try: asset_id = UUID(str(asset_id))
        except (TypeError, ValueError, AttributeError): raise TripNotFound() from None
        with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
            self._editor(cur, trip_id, user_id)
            cur.execute('SELECT original_name FROM trip_plan.assets WHERE trip_id=%s AND id=%s', (trip_id, asset_id))
            row = cur.fetchone()
            if not row: raise TripNotFound()
            return {'id': str(asset_id), 'name': row[0], 'url': f'/trips/{trip_id}/assets/{asset_id}'}

    def read(self, trip_id, asset_id, user_id=None, view_key=None):
        try: trip_id, asset_id = UUID(str(trip_id)), UUID(str(asset_id))
        except (TypeError, ValueError, AttributeError): raise TripNotFound() from None
        try:
            with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
                _, role = TripStore._locked_trip(cur, trip_id, user_id, view_key)
                if role == 'viewer':
                    cur.execute('SELECT EXISTS (SELECT 1 FROM trip_plan.trip_covers WHERE trip_id=%s AND asset_id=%s) OR EXISTS (SELECT 1 FROM trip_plan.expenses WHERE trip_id=%s AND receipt_asset_id=%s) OR EXISTS (SELECT 1 FROM trip_plan.hotel_photos WHERE trip_id=%s AND asset_id=%s) OR EXISTS (SELECT 1 FROM trip_plan.food_place_photos WHERE trip_id=%s AND asset_id=%s) OR EXISTS (SELECT 1 FROM trip_plan.check_in_photos WHERE trip_id=%s AND asset_id=%s)', (trip_id, asset_id, trip_id, asset_id, trip_id, asset_id, trip_id, asset_id, trip_id, asset_id))
                    if not cur.fetchone()[0]: raise TripNotFound()
                cur.execute('SELECT object_key,mime_type,size_bytes FROM trip_plan.assets WHERE trip_id=%s AND id=%s', (trip_id, asset_id))
                row = cur.fetchone()
                if not row: raise TripNotFound()
                key, mime, size = row
                with self._client.stream('GET', self._storage_path(key).replace('/storage/v1/object/', '/storage/v1/object/authenticated/', 1), headers=self._headers(), timeout=30, follow_redirects=False) as response:
                    if response.status_code != 200: raise StorageUnavailable('Image storage unavailable')
                    chunks, total = [], 0
                    for chunk in response.iter_bytes():
                        total += len(chunk)
                        if total > MAX_STORED_IMAGE_BYTES or total > size: raise StorageUnavailable('Invalid stored image')
                        chunks.append(chunk)
                    if total != size: raise StorageUnavailable('Invalid stored image')
                    return b''.join(chunks), mime
        except httpx.HTTPError:
            raise StorageUnavailable('Image storage unavailable') from None

    def queue_abandoned_asset(self, grace_seconds=7200):
        """Queue one old, unattached asset, rechecking under the trip lock.

        This is a trusted maintenance action; never expose as an unauthenticated
        route. All attachment writes must acquire the same trip lock.
        """
        if type(grace_seconds) is not int or grace_seconds < 3600:
            raise ValueError('At least one hour grace is required')
        with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
            cur.execute("""SELECT a.trip_id,a.id FROM trip_plan.assets a
                WHERE a.created_at < now() - (%s * interval '1 second')
                  AND NOT EXISTS (SELECT 1 FROM trip_plan.trip_covers c WHERE c.trip_id=a.trip_id AND c.asset_id=a.id)
                  AND NOT EXISTS (SELECT 1 FROM trip_plan.expenses e WHERE e.trip_id=a.trip_id AND e.receipt_asset_id=a.id)
                  AND NOT EXISTS (SELECT 1 FROM trip_plan.hotel_photos h WHERE h.trip_id=a.trip_id AND h.asset_id=a.id)
                  AND NOT EXISTS (SELECT 1 FROM trip_plan.food_place_photos f WHERE f.trip_id=a.trip_id AND f.asset_id=a.id)
                  AND NOT EXISTS (SELECT 1 FROM trip_plan.check_in_photos c WHERE c.trip_id=a.trip_id AND c.asset_id=a.id)
                ORDER BY a.created_at LIMIT 1""", (grace_seconds,))
            row = cur.fetchone()
            if not row: return False
            trip_id, asset_id = row
            cur.execute('SELECT id FROM trip_plan.trips WHERE id=%s FOR UPDATE', (trip_id,))
            if not cur.fetchone(): return False
            cur.execute("""DELETE FROM trip_plan.assets a WHERE a.trip_id=%s AND a.id=%s
                  AND a.created_at < now() - (%s * interval '1 second')
                  AND NOT EXISTS (SELECT 1 FROM trip_plan.trip_covers c WHERE c.trip_id=a.trip_id AND c.asset_id=a.id)
                  AND NOT EXISTS (SELECT 1 FROM trip_plan.expenses e WHERE e.trip_id=a.trip_id AND e.receipt_asset_id=a.id)
                  AND NOT EXISTS (SELECT 1 FROM trip_plan.hotel_photos h WHERE h.trip_id=a.trip_id AND h.asset_id=a.id)
                  AND NOT EXISTS (SELECT 1 FROM trip_plan.food_place_photos f WHERE f.trip_id=a.trip_id AND f.asset_id=a.id)
                  AND NOT EXISTS (SELECT 1 FROM trip_plan.check_in_photos c WHERE c.trip_id=a.trip_id AND c.asset_id=a.id)
                RETURNING a.id""", (trip_id, asset_id, grace_seconds))
            return bool(cur.fetchone())

    def cleanup_next(self):
        """Delete one queued object, returning True when removed, False when none/failed.

        The worker must retry failures. A crash after remote deletion is safe to
        retry because removing a missing object is idempotent in batch deletion.
        """
        with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
            # Uploads and attachment writes take the trip lock before touching
            # this queue. Follow the same order to avoid racing a retry or
            # deadlocking an asset-delete trigger on the queue row.
            cur.execute('SELECT id, object_key FROM trip_plan.storage_cleanup_queue ORDER BY id LIMIT 1')
            candidate = cur.fetchone()
            if not candidate: return False
            queue_id, key = candidate
            try:
                trip_id = UUID(key.split('/', 1)[0])
            except (ValueError, TypeError, AttributeError):
                trip_id = None  # Legacy non-trip keys cannot be minted by upload().
            if trip_id is not None:
                cur.execute('SELECT id FROM trip_plan.trips WHERE id=%s FOR UPDATE', (trip_id,))
            cur.execute('SELECT id, object_key FROM trip_plan.storage_cleanup_queue WHERE id=%s FOR UPDATE SKIP LOCKED', (queue_id,))
            locked = cur.fetchone()
            if not locked or locked[1] != key: return False
            # A commit may have succeeded even if the client lost its reply.
            # In that case the upload's compensating enqueue is stale; remove
            # the queue item, never the object referenced by a live asset.
            cur.execute('SELECT EXISTS (SELECT 1 FROM trip_plan.assets WHERE object_key=%s)', (key,))
            if cur.fetchone()[0]:
                cur.execute('DELETE FROM trip_plan.storage_cleanup_queue WHERE id=%s', (queue_id,))
                return True
            try:
                response = self._client.request('DELETE', f'{self._storage_url}/storage/v1/object/{quote(self._bucket, safe="")}', headers=self._headers(), json={'prefixes': [key]}, timeout=30, follow_redirects=False)
                ok = 200 <= response.status_code < 300
            except httpx.HTTPError:
                ok = False
            if ok:
                cur.execute('DELETE FROM trip_plan.storage_cleanup_queue WHERE id=%s', (queue_id,))
            else:
                cur.execute("UPDATE trip_plan.storage_cleanup_queue SET attempts=attempts+1,last_error='Storage cleanup failed' WHERE id=%s", (queue_id,))
            return ok
