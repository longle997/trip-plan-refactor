"""OSRM route distance for confirmed itinerary pins. Never Nominatim or haversine km."""
from __future__ import annotations

import asyncio
import time

import httpx

# project-osrm.org is driving-only (bike/foot return the same geometry). FOSSGIS hosts one graph per mode.
OSRM_HOST = 'routing.openstreetmap.de'
OSRM_ENDPOINTS = {
    'driving': 'https://routing.openstreetmap.de/routed-car/route/v1/driving',
    'bike': 'https://routing.openstreetmap.de/routed-bike/route/v1/driving',
    'foot': 'https://routing.openstreetmap.de/routed-foot/route/v1/driving',
}
OSRM_PROFILES = frozenset(OSRM_ENDPOINTS)
DEFAULT_PROFILE = 'driving'
USER_AGENT = 'TripPlan/1.0 (https://github.com/longle997/trip-plan-refactor)'
CACHE_TTL_SECONDS = 24 * 60 * 60
FAILURE_TTL_SECONDS = 60
MAX_PINS = 40
TIMEOUT = 8.0
MIN_INTERVAL_SECONDS = 1.0

_CACHE: dict[tuple, tuple[float, dict, bool]] = {}
_LOCK = asyncio.Lock()
_LAST_CALL = 0.0


def clear_cache():
    _CACHE.clear()


def empty_journey():
    return {'km': None}


def journey_profile(value):
    text = str(value or '').strip().lower()
    return text if text in OSRM_PROFILES else DEFAULT_PROFILE


def osrm_route_url(profile, path):
    return f'{OSRM_ENDPOINTS[journey_profile(profile)]}/{path}'


def _parse_pin(value):
    text = ' '.join(str(value or '').split())
    if ',' not in text:
        return None
    lat_text, lng_text = text.split(',', 1)
    try:
        lat = float(lat_text)
        lng = float(lng_text)
    except (TypeError, ValueError):
        return None
    if not -90 <= lat <= 90 or not -180 <= lng <= 180:
        return None
    return (lng, lat)


def _clean_pins(pins):
    cleaned = []
    for value in (pins or [])[:MAX_PINS]:
        point = _parse_pin(value)
        if point:
            cleaned.append(point)
    return cleaned


async def _throttle():
    global _LAST_CALL
    async with _LOCK:
        now = time.monotonic()
        wait = MIN_INTERVAL_SECONDS - (now - _LAST_CALL)
        if wait > 0:
            await asyncio.sleep(wait)
        _LAST_CALL = time.monotonic()


async def day_journey(pins, client: httpx.AsyncClient, profile: str = DEFAULT_PROFILE):
    cleaned = _clean_pins(pins)
    if len(cleaned) < 2:
        return empty_journey()
    mode = journey_profile(profile)
    key = (mode, *tuple(f'{lng:.6f},{lat:.6f}' for lng, lat in cleaned))
    cached = _CACHE.get(key)
    now = time.monotonic()
    if cached:
        stored_at, body, ok = cached
        ttl = CACHE_TTL_SECONDS if ok else FAILURE_TTL_SECONDS
        if now - stored_at < ttl:
            return body
    path = ';'.join(f'{lng},{lat}' for lng, lat in cleaned)
    await _throttle()
    try:
        response = await client.get(
            osrm_route_url(mode, path),
            params={'overview': 'false'},
            headers={'User-Agent': USER_AGENT, 'Accept': 'application/json'},
            timeout=TIMEOUT,
            follow_redirects=False,
        )
        if response.status_code != 200:
            result = empty_journey()
            _CACHE[key] = (time.monotonic(), result, False)
            return result
        payload = response.json()
        routes = payload.get('routes') if isinstance(payload, dict) else None
        distance = routes[0].get('distance') if isinstance(routes, list) and routes and isinstance(routes[0], dict) else None
        km = round(float(distance) / 1000, 1) if distance is not None else 0
        result = empty_journey() if km <= 0 else {'km': km}
        _CACHE[key] = (time.monotonic(), result, True)
        return result
    except (httpx.HTTPError, httpx.InvalidURL, TypeError, ValueError, KeyError, IndexError):
        result = empty_journey()
        _CACHE[key] = (time.monotonic(), result, False)
        return result
