from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path
import sqlite3


class SqliteDatabase:
    """Shared connection policy for local-only repository adapters."""

    def __init__(self, path: Path):
        self.path = path

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        with closing(sqlite3.connect(self.path)) as connection:
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA foreign_keys = ON")
            with connection:
                yield connection
