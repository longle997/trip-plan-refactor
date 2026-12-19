"""Synthetic identity for PostgreSQL behavior tests, not for provider acceptance."""
from uuid import UUID

OWNER = UUID("20000000-0000-0000-0000-000000000001")
OWNER_HEADER = {"Authorization": "Bearer test-only-owner"}


class FixtureIdentity:
    def user_id(self, token: str | None):
        return OWNER if token == "test-only-owner" else None
