import re

from ..utils.calendar import parse_calendar_date
from .workspace import EntryKind


class InvalidWorkspace(Exception):
    """The requested workspace definition or value is invalid."""


_FIELDS = {
    "lodging": ("name", "location", "phone", "lat", "lng"),
    "ride": ("name", "mode", "start", "arrival", "pickup", "phone", "date", "arrivalDate"),
    "rental": ("name", "phone", "location", "pickupDate", "returnDate"),
    "check-in": ("name", "location", "fee"),
    "food": ("name", "location", "opens", "closes", "price", "eaten"),
}
_REQUIRED = {
    "lodging": ("name", "location"),
    "ride": ("mode", "start", "pickup"),
    "rental": ("name",),
    "check-in": ("name",),
    "food": ("name",),
}
_CLOCK = re.compile(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]")
_MAX_VND = 9_007_199_254_740_991


def validated_name(value: str, *, maximum: int = 120) -> str:
    name = value.strip()
    if not 1 <= len(name) <= maximum:
        raise InvalidWorkspace(f"Enter a name of 1 to {maximum} characters.")
    return name


def builtin_fields(kind: EntryKind) -> tuple[str, ...]:
    return _FIELDS[kind]


def builtin_values(kind: EntryKind, values: dict[str, str]) -> dict[str, str]:
    fields = builtin_fields(kind)
    if values.keys() - set(fields):
        raise InvalidWorkspace("A value does not belong to this section.")
    clean = {key: values.get(key, "").strip() for key in fields}
    if any(not clean[key] for key in _REQUIRED[kind]):
        raise InvalidWorkspace("Complete the required section fields.")
    if clean["name"]:
        validated_name(clean["name"], maximum=160 if kind == "check-in" else 120)
    if len(clean.get("phone", "")) > 40:
        raise InvalidWorkspace("Phone must be 40 characters or fewer.")
    for field in ("start", "arrival", "opens", "closes"):
        if value := clean.get(field):
            if not _CLOCK.fullmatch(value):
                raise InvalidWorkspace("Use a valid HH:MM clock time.")
    for field in ("date", "arrivalDate", "pickupDate", "returnDate"):
        if value := clean.get(field):
            try:
                parse_calendar_date(value)
            except ValueError:
                raise InvalidWorkspace("Use a valid ISO date.") from None
    for field in ("fee", "price"):
        if value := clean.get(field):
            if not re.fullmatch(r"[0-9]{1,16}", value) or int(value) > _MAX_VND:
                raise InvalidWorkspace("Enter a nonnegative whole VND amount.")
            clean[field] = str(int(value))
    if kind == "ride":
        if clean["mode"] not in ("plane", "car"):
            raise InvalidWorkspace("Select a valid transport mode.")
        if clean["date"] and clean["arrivalDate"] and clean["arrivalDate"] < clean["date"]:
            raise InvalidWorkspace("The arrival date cannot be before departure.")
    if kind == "rental" and clean["pickupDate"] and clean["returnDate"] and clean["returnDate"] < clean["pickupDate"]:
        raise InvalidWorkspace("The return date cannot be before pickup.")
    if kind == "food":
        if bool(clean["opens"]) != bool(clean["closes"]):
            raise InvalidWorkspace("Enter both opening and closing times, or leave both blank.")
        if clean["eaten"] not in ("", "yes", "no"):
            raise InvalidWorkspace("The eaten status must be yes or no.")
    if kind == "lodging":
        lat, lng = clean.get("lat", ""), clean.get("lng", "")
        if bool(lat) != bool(lng):
            raise InvalidWorkspace("A lodging pin needs both latitude and longitude.")
        if lat:
            try:
                latitude, longitude = float(lat), float(lng)
            except ValueError as error:
                raise InvalidWorkspace("Use numeric lodging coordinates.") from error
            if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
                raise InvalidWorkspace("Lodging coordinates are out of range.")
            if not (latitude == latitude and longitude == longitude):
                raise InvalidWorkspace("Use numeric lodging coordinates.")
            clean["lat"], clean["lng"] = lat, lng
        else:
            clean.pop("lat", None)
            clean.pop("lng", None)
    return clean
