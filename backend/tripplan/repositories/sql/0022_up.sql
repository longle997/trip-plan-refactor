CREATE TABLE agent_trip_drafts (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    revision integer NOT NULL CHECK (revision >= 1),
    content_hash text NOT NULL,
    payload jsonb NOT NULL,
    state text NOT NULL CHECK (state IN (
        'draft', 'awaiting_approval', 'approved', 'cancelled', 'expired', 'consumed'
    )),
    operation_id uuid NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agent_trip_drafts_by_owner ON agent_trip_drafts (owner_id, updated_at DESC);

CREATE TABLE agent_approvals (
    id uuid PRIMARY KEY,
    draft_id uuid NOT NULL REFERENCES agent_trip_drafts (id) ON DELETE CASCADE,
    revision integer NOT NULL CHECK (revision >= 1),
    content_hash text NOT NULL,
    owner_id uuid NOT NULL,
    approved_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz,
    revoked_at timestamptz,
    UNIQUE (draft_id, revision)
);

CREATE TABLE agent_operations (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    draft_id uuid NOT NULL REFERENCES agent_trip_drafts (id) ON DELETE RESTRICT,
    revision integer NOT NULL CHECK (revision >= 1),
    request_hash text NOT NULL,
    status text NOT NULL CHECK (status IN ('pending', 'succeeded', 'retryable', 'failed')),
    trip_id uuid,
    error_code text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX agent_operations_one_pending
    ON agent_operations (id) WHERE status = 'pending';

CREATE TABLE agent_audit_events (
    id uuid PRIMARY KEY,
    correlation_id uuid NOT NULL,
    actor_id uuid,
    event_type text NOT NULL,
    target_id text,
    outcome text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE agent_trip_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_audit_events ENABLE ROW LEVEL SECURITY;
