from collections.abc import Callable
from time import time

from ..repositories.session import Sessions
from ..utils.tokens import new_token, token_digest

SESSION_SECONDS = 12 * 60 * 60


class LocalSessionService:
    """Opaque sessions for the single synthetic local owner, not real login."""

    def __init__(self, repository: Sessions, clock: Callable[[], float] = time):
        self.repository = repository
        self.clock = clock

    def signed_in(self, token: str | None) -> bool:
        digest = token_digest(token)
        return digest is not None and self.repository.active(digest, int(self.clock()))

    def sign_in(self, previous_token: str | None) -> str:
        token = new_token()
        digest = token_digest(token)
        assert digest is not None
        now = int(self.clock())
        self.repository.issue(digest, now + SESSION_SECONDS, now, token_digest(previous_token))
        return token

    def sign_out(self, token: str | None) -> None:
        digest = token_digest(token)
        if digest is not None:
            self.repository.revoke(digest)
