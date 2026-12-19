import re
from datetime import date, timedelta
from typing import Annotated

from pydantic import BeforeValidator


def parse_calendar_date(value: object) -> date:
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError("Use an ISO date in YYYY-MM-DD format.")
    return date.fromisoformat(value)


IsoDate = Annotated[date, BeforeValidator(parse_calendar_date)]


def inclusive_dates(first: date, last: date):
    for offset in range((last - first).days + 1):
        yield first + timedelta(days=offset)
