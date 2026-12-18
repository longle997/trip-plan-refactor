"""Domain failures shared by trip persistence and HTTP adapters."""


class TripNotFound(Exception):
    """The trip is absent or the caller cannot access it."""


class Forbidden(Exception):
    """An authenticated user cannot perform this operation."""


class RevisionConflict(Exception):
    """A caller's view of the trip is stale."""


class UnsupportedTripContent(Exception):
    """The initial backend slice cannot safely represent existing content."""
