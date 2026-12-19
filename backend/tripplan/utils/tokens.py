from hashlib import sha256
import re
from secrets import token_urlsafe

_TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")


def new_token() -> str:
    return token_urlsafe(32)


def token_digest(token: str | None) -> str | None:
    if token is None or not _TOKEN.fullmatch(token):
        return None
    return sha256(token.encode("ascii")).hexdigest()
