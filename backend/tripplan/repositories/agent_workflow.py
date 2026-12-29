from datetime import datetime, timedelta, timezone
from hashlib import sha256
from json import dumps
from uuid import UUID, uuid4

from psycopg import Connection
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from ..models.agent import AgentError, ItineraryDraft
from ..models.itinerary import Activity
from .database import PostgresDatabase
from .itinerary import PostgresItineraryRepository

VN = timezone(timedelta(hours=7))
DRAFT_TTL = timedelta(days=7)


def content_hash(payload: dict) -> str:
    canonical = dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + sha256(canonical.encode()).hexdigest()


def itinerary_payload(draft: ItineraryDraft) -> dict:
    return draft.model_dump(mode="json", by_alias=True)


class AgentWorkflowRepository:
    def __init__(self, db: PostgresDatabase):
        self.db = db

    def get_draft(self, draft_id: UUID, owner_id: UUID) -> dict | None:
        with self.db.connect(snapshot=True) as conn:
            row = conn.execute(
                "SELECT * FROM agent_trip_drafts WHERE id = %s AND owner_id = %s",
                (draft_id, owner_id),
            ).fetchone()
        return dict(row) if row else None

    def get_operation(self, operation_id: UUID, owner_id: UUID) -> dict | None:
        with self.db.connect(snapshot=True) as conn:
            row = conn.execute(
                "SELECT * FROM agent_operations WHERE id = %s AND owner_id = %s",
                (operation_id, owner_id),
            ).fetchone()
        return dict(row) if row else None

    def prepare(self, owner_id: UUID, itinerary: ItineraryDraft, draft_id: UUID | None) -> dict:
        payload = itinerary_payload(itinerary)
        digest = content_hash(payload)
        now = datetime.now(VN)
        expires = now + DRAFT_TTL
        with self.db.connect() as conn:
            current = None
            if draft_id is not None:
                current = conn.execute(
                    "SELECT * FROM agent_trip_drafts WHERE id = %s AND owner_id = %s FOR UPDATE",
                    (draft_id, owner_id),
                ).fetchone()
                if current is None:
                    raise AgentError("NOT_FOUND_OR_FORBIDDEN", "Draft not found.")
                if current["state"] in {"consumed", "cancelled"}:
                    raise AgentError("VALIDATION_ERROR", "This draft can no longer be changed.")
            if current is None:
                draft_id = uuid4()
                operation_id = uuid4()
                conn.execute(
                    """INSERT INTO agent_trip_drafts
                       (id, owner_id, revision, content_hash, payload, state, operation_id, expires_at)
                       VALUES (%s, %s, 1, %s, %s, 'awaiting_approval', %s, %s)""",
                    (draft_id, owner_id, digest, Jsonb(payload), operation_id, expires),
                )
                conn.execute(
                    """INSERT INTO agent_operations
                       (id, owner_id, draft_id, revision, request_hash, status)
                       VALUES (%s, %s, %s, 1, %s, 'pending')""",
                    (operation_id, owner_id, draft_id, digest),
                )
            elif current["content_hash"] == digest and current["state"] != "expired":
                return dict(current)
            else:
                conn.execute(
                    """UPDATE agent_approvals SET revoked_at = %s
                        WHERE draft_id = %s AND consumed_at IS NULL AND revoked_at IS NULL""",
                    (now, draft_id),
                )
                revision = current["revision"] + 1
                operation_id = current["operation_id"]
                conn.execute(
                    """UPDATE agent_trip_drafts SET revision = %s, content_hash = %s, payload = %s,
                           state = 'awaiting_approval', expires_at = %s, updated_at = %s
                     WHERE id = %s""",
                    (revision, digest, Jsonb(payload), expires, now, draft_id),
                )
                conn.execute(
                    """UPDATE agent_operations SET revision = %s, request_hash = %s, status = 'pending',
                           trip_id = NULL, error_code = NULL, updated_at = %s
                     WHERE id = %s AND status <> 'succeeded'""",
                    (revision, digest, now, operation_id),
                )
            row = conn.execute("SELECT * FROM agent_trip_drafts WHERE id = %s", (draft_id,)).fetchone()
        return dict(row)

    def decide(self, draft_id: UUID, owner_id: UUID, approve: bool) -> dict:
        now = datetime.now(VN)
        with self.db.connect() as conn:
            draft = conn.execute(
                "SELECT * FROM agent_trip_drafts WHERE id = %s AND owner_id = %s FOR UPDATE",
                (draft_id, owner_id),
            ).fetchone()
            if draft is None:
                raise AgentError("NOT_FOUND_OR_FORBIDDEN", "Draft not found.")
            if draft["expires_at"] <= now:
                conn.execute(
                    "UPDATE agent_trip_drafts SET state = 'expired', updated_at = %s WHERE id = %s",
                    (now, draft_id),
                )
                raise AgentError("VALIDATION_ERROR", "This draft has expired.")
            if draft["state"] == "consumed":
                raise AgentError("VALIDATION_ERROR", "This draft was already saved.")
            if not approve:
                conn.execute(
                    "UPDATE agent_trip_drafts SET state = 'cancelled', updated_at = %s WHERE id = %s",
                    (now, draft_id),
                )
                conn.execute(
                    "UPDATE agent_approvals SET revoked_at = %s WHERE draft_id = %s AND consumed_at IS NULL",
                    (now, draft_id),
                )
                row = conn.execute("SELECT * FROM agent_trip_drafts WHERE id = %s", (draft_id,)).fetchone()
                return dict(row)
            conn.execute(
                """INSERT INTO agent_approvals (id, draft_id, revision, content_hash, owner_id, expires_at)
                   VALUES (%s, %s, %s, %s, %s, %s)
                   ON CONFLICT (draft_id, revision) DO UPDATE SET revoked_at = NULL, consumed_at = NULL,
                     approved_at = EXCLUDED.approved_at, expires_at = EXCLUDED.expires_at""",
                (uuid4(), draft_id, draft["revision"], draft["content_hash"], owner_id, draft["expires_at"]),
            )
            conn.execute(
                "UPDATE agent_trip_drafts SET state = 'approved', updated_at = %s WHERE id = %s",
                (now, draft_id),
            )
            row = conn.execute("SELECT * FROM agent_trip_drafts WHERE id = %s", (draft_id,)).fetchone()
        return dict(row)

    def commit(self, owner_id: UUID, draft_id: UUID, revision: int, operation_id: UUID) -> dict:
        now = datetime.now(VN)
        with self.db.connect() as conn:
            operation = conn.execute(
                "SELECT * FROM agent_operations WHERE id = %s AND owner_id = %s FOR UPDATE",
                (operation_id, owner_id),
            ).fetchone()
            if operation is None:
                raise AgentError("NOT_FOUND_OR_FORBIDDEN", "Operation not found.")
            if operation["status"] == "succeeded" and operation["draft_id"] == draft_id and operation["revision"] == revision:
                return dict(operation)
            if operation["status"] == "succeeded":
                raise AgentError("VALIDATION_ERROR", "This operation already saved a different draft.")
            draft = conn.execute(
                "SELECT * FROM agent_trip_drafts WHERE id = %s AND owner_id = %s FOR UPDATE",
                (draft_id, owner_id),
            ).fetchone()
            if draft is None or draft["operation_id"] != operation_id:
                raise AgentError("NOT_FOUND_OR_FORBIDDEN", "Draft not found.")
            if draft["revision"] != revision or draft["content_hash"] != operation["request_hash"]:
                raise AgentError("STALE_DRAFT", "Revision is not the current draft.")
            if draft["expires_at"] <= now:
                raise AgentError("VALIDATION_ERROR", "This draft has expired.")
            approval = conn.execute(
                """SELECT * FROM agent_approvals
                    WHERE draft_id = %s AND revision = %s AND owner_id = %s
                      AND consumed_at IS NULL AND revoked_at IS NULL
                      AND expires_at > %s
                    FOR UPDATE""",
                (draft_id, revision, owner_id, now),
            ).fetchone()
            if approval is None:
                raise AgentError("APPROVAL_REQUIRED", "Approve this revision on Go-Mates first.")
            itinerary = ItineraryDraft.model_validate(draft["payload"])
            trip_id = uuid4()
            start = itinerary.start_date
            end = itinerary.end_date or start
            conn.execute(
                """INSERT INTO trips (id, title, start_date, end_date, owner_id, itinerary_mode)
                   VALUES (%s, %s, %s, %s, %s, %s)""",
                (trip_id, itinerary.title, start, end, owner_id, itinerary.itinerary_mode),
            )
            for position, day in enumerate(itinerary.days):
                day_id = uuid4()
                conn.execute(
                    "INSERT INTO itinerary_days (id, trip_id, date, position) VALUES (%s, %s, %s, %s)",
                    (day_id, trip_id, day.date, position),
                )
                for item in day.activities:
                    activity = _activity_from_draft(conn, item)
                    PostgresItineraryRepository._insert_activity(conn, trip_id, day_id, activity)
            conn.execute(
                "UPDATE agent_approvals SET consumed_at = %s WHERE id = %s",
                (now, approval["id"]),
            )
            conn.execute(
                "UPDATE agent_trip_drafts SET state = 'consumed', updated_at = %s WHERE id = %s",
                (now, draft_id),
            )
            conn.execute(
                """UPDATE agent_operations SET status = 'succeeded', trip_id = %s, updated_at = %s
                   WHERE id = %s""",
                (trip_id, now, operation_id),
            )
            conn.execute(
                """INSERT INTO agent_audit_events (id, correlation_id, actor_id, event_type, target_id, outcome)
                   VALUES (%s, %s, %s, 'create_trip', %s, 'succeeded')""",
                (uuid4(), operation_id, owner_id, str(trip_id)),
            )
            row = conn.execute("SELECT * FROM agent_operations WHERE id = %s", (operation_id,)).fetchone()
        return dict(row)


def _activity_from_draft(conn: Connection[DictRow], item) -> Activity:
    lat, lng, map_url, location = item.lat, item.lng, item.map_url, item.location
    if item.location_id:
        row = conn.execute(
            "SELECT name, lat, lng, map_url FROM location_catalog WHERE id = %s AND active",
            (item.location_id,),
        ).fetchone()
        if row is None:
            raise AgentError("VALIDATION_ERROR", "Unknown catalog location.")
        if lat is None:
            lat, lng = row["lat"], row["lng"]
        if not map_url and row["map_url"]:
            map_url = row["map_url"]
        if not location:
            location = row["name"]
    return Activity(
        id=uuid4(),
        title=item.title,
        time=item.time,
        location=location,
        notes=item.notes,
        lat=lat,
        lng=lng,
        map_url=map_url or "",
        day_part=item.day_part,
    )
