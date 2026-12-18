"""Canonical trip identifiers and identifiers for rows in a trip document."""

from uuid import UUID

from .trip_errors import TripNotFound


def _uuid(value):
    try:
        return UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        raise TripNotFound() from None


def record_id(value):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError('Invalid row identity') from None
