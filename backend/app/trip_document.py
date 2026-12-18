"""Trip payload validation that does not depend on a database connection."""

from dataclasses import dataclass
from datetime import date
import json
import re
from urllib.parse import urlsplit

from .trip_identity import _uuid, record_id

STANDARD_SECTIONS = ('itinerary', 'people', 'expenses', 'hotel', 'transit', 'favourite')


@dataclass(frozen=True)
class TripDocument:
    title: str
    mode: str
    order: list[str]
    custom_sections: dict[str, dict]
    check_ins: list
    food_places: list


def validate_document(trip_id, content) -> TripDocument:
    """Check the document envelope without modifying its legacy fields."""
    if not isinstance(content, dict):
        raise ValueError('Invalid trip content')
    if content.get('id') is not None and _uuid(content['id']) != trip_id:
        raise ValueError('Trip identity mismatch')
    required = (
        'days',
        'people',
        'expenses',
        'hotels',
        'transit',
        'rentalVehicles',
        'customSections',
        'sectionOrder',
    )
    if (
        any(not isinstance(content.get(key), list) for key in required)
        or not isinstance(content.get('columns'), dict)
        or not isinstance(content.get('votes', {}), dict)
    ):
        raise ValueError('Trip document is incomplete')
    title, mode = content.get('title'), content.get('mode')
    if (
        not isinstance(title, str)
        or not 1 <= len(title.strip()) <= 100
        or mode not in ('parts', 'hourly')
    ):
        raise ValueError('Invalid trip title or schedule mode')
    order, custom_sections = content['sectionOrder'], content['customSections']
    if (
        any(not isinstance(k, str) for k in order)
        or len(set(order)) != len(order)
        or 'itinerary' not in order
    ):
        raise ValueError('Invalid section order')
    if any(
        not isinstance(section, dict) or not isinstance(section.get('id'), str)
        for section in custom_sections
    ):
        raise ValueError('Invalid custom section')
    custom_map = {s['id']: s for s in custom_sections}
    if len(custom_map) != len(custom_sections) or set(order) != set(
        k for k in order if k in STANDARD_SECTIONS
    ) | set(custom_map):
        raise ValueError('Invalid section identities')
    if any(key in STANDARD_SECTIONS or key == 'rentalVehicles' for key in custom_map):
        raise ValueError('Invalid custom section identity')
    allowed_columns = set(order) | {'rentalVehicles'}
    if any(
        key not in allowed_columns or not isinstance(value, list)
        for key, value in content['columns'].items()
    ):
        raise ValueError('Invalid column definitions')
    if 'transit' not in order and (
        content['transit']
        or content['rentalVehicles']
        or content['columns'].get('rentalVehicles')
    ):
        raise ValueError('Removed transit section has content')
    check_ins = content.get('checkIns', [])
    food_places = content.get('foodPlaces', [])
    if not isinstance(check_ins, list) or not isinstance(food_places, list):
        raise ValueError('Invalid favourite rows')
    if 'favourite' not in order and (
        check_ins or food_places or content['columns'].get('favourite')
    ):
        raise ValueError('Removed section has content')
    if content['columns'].get('favourite'):
        raise ValueError('Invalid column definitions')
    for section, field in (
        ('people', 'people'),
        ('expenses', 'expenses'),
        ('hotel', 'hotels'),
    ):
        if section not in order and content[field]:
            raise ValueError('Removed section has content')
    if len(json.dumps(content, ensure_ascii=False)) > 5_000_000:
        raise ValueError('Trip document too large')
    return TripDocument(title.strip(), mode, order, custom_map, check_ins, food_places)


def string(value, maximum=None, required=False):
    if (
        not isinstance(value, str)
        or (required and not value.strip())
        or (maximum is not None and len(value) > maximum)
    ):
        raise ValueError('Invalid text field')
    return value


def validate_custom_values(value):
    if not isinstance(value, dict) or any(
        not isinstance(k, str) or not isinstance(v, str) for k, v in value.items()
    ):
        raise ValueError('Invalid custom values')


def optional_date(value):
    if value is None or value == '':
        return None
    if not isinstance(value, str) or len(value) != 10:
        raise ValueError('Invalid date')
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise ValueError('Invalid date') from None


def optional_time(value):
    if value is None or value == '':
        return None
    if not isinstance(value, str) or not re.fullmatch(
        r'(?:[01][0-9]|2[0-3]):[0-5][0-9]', value
    ):
        raise ValueError('Invalid time')
    return value


def money(value, zero=False):
    if (
        isinstance(value, bool)
        or not isinstance(value, int)
        or not (0 if zero else 1) <= value <= 9007199254740991
    ):
        raise ValueError('Invalid money amount')
    return value


def maps_url(value):
    value = string(value, 2048)
    if not value:
        return value
    try:
        parsed = urlsplit(value)
        host = parsed.hostname
        allowed = host in ('maps.google.com', 'maps.app.goo.gl') or (
            host in ('google.com', 'www.google.com', 'www.google.com.vn', 'goo.gl')
            and (parsed.path == '/maps' or parsed.path.startswith('/maps/'))
        )
        if (
            parsed.scheme != 'https'
            or not allowed
            or parsed.username
            or parsed.password
        ):
            raise ValueError('Invalid Maps URL')
        _ = parsed.port
    except ValueError:
        raise ValueError('Invalid Maps URL') from None
    return value


def image_id(value):
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError('Invalid image reference')
    return record_id(value.get('id'))


def trimmed(value, maximum, required=False):
    text = string(value if value is not None else '', None, False).strip()
    if (required and not text) or len(text) > maximum:
        raise ValueError('Invalid text field')
    return text
