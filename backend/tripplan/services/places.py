"""Nominatim place suggestions for itinerary pins. Never used for km."""
from __future__ import annotations

import asyncio
import re
import time
from urllib.parse import quote

import httpx

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "TripPlan/1.0 (https://github.com/longle997/trip-plan-refactor)"
TIMEOUT = 5.0
FETCH_LIMIT = 10
MIN_INTERVAL_SECONDS = 1.0
CACHE_TTL_SECONDS = 5 * 60
MIN_QUERY_LENGTH = 4
MAX_RESULTS = 5
CITY_SPLIT = re.compile(r"\s*(?:[&/|,+]| and | và )\s*", re.IGNORECASE)
_COORD_PAIR = re.compile(r"^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$")
_CJK_ONLY = re.compile(r"^[\u3000-\u9FFF\u3040-\u30FF\uFF00-\uFFEF\uAC00-\uD7AF\s·・]+$")
_GENERIC_AMENITY = {
    "cafe", "café", "coffee", "coffee shop", "restaurant", "hotel", "hostel", "motel",
    "bar", "pub", "bakery", "parking", "park", "shop", "store", "supermarket",
}
_COUNTRY_ALIASES = (
    (re.compile(r"\bNhật Bản\b", re.IGNORECASE), "Japan"),
    (re.compile(r"\bViệt Nam\b", re.IGNORECASE), "Vietnam"),
)

_CACHE: dict[tuple[str, str], tuple[float, dict]] = {}
_LOCK = asyncio.Lock()
_LAST_CALL = 0.0


def clear_cache():
    _CACHE.clear()


def _clean(value, maximum=160, minimum=1):
    text = " ".join(str(value or "").split())
    return text[:maximum] if len(text) >= minimum else ""


def _empty_payload(unavailable=False):
    return {"suggestions": [], "provider": "nominatim", "unavailable": bool(unavailable)}


def _maps_search_query(name):
    label = str(name or "").strip()
    if not label or _COORD_PAIR.match(label):
        return ""
    for pattern, english in _COUNTRY_ALIASES:
        label = pattern.sub(english, label)
    parts = [part.strip() for part in label.split(",") if part.strip()]
    if len(parts) >= 2 and parts[0].casefold() in _GENERIC_AMENITY:
        parts = parts[1:]
    geocodable = [part for part in parts if not _CJK_ONLY.match(part)]
    return ", ".join(geocodable or parts)


def _pin_map(lat, lng, name=""):
    query = _maps_search_query(name)
    if query:
        return f"https://www.google.com/maps/search/?api=1&query={quote(query)}"
    return f"https://www.google.com/maps/search/?api=1&query={lat},{lng}"


def _rows_from_body(body):
    rows = body if isinstance(body, list) else []
    results = []
    seen = set()
    for item in rows:
        if not isinstance(item, dict):
            continue
        try:
            lat = float(item["lat"])
            lng = float(item["lon"])
        except (KeyError, TypeError, ValueError):
            continue
        if not -90 <= lat <= 90 or not -180 <= lng <= 180:
            continue
        name = " ".join(str(item.get("display_name") or item.get("name") or "").split())[:160]
        if not name:
            continue
        stamp = (round(lat, 6), round(lng, 6))
        if stamp in seen:
            continue
        seen.add(stamp)
        results.append({
            "name": name, "address": name, "lat": lat, "lng": lng,
            "map": _pin_map(lat, lng, name), "provider": "nominatim",
        })
    return results


async def _throttle():
    global _LAST_CALL
    async with _LOCK:
        now = time.monotonic()
        wait = MIN_INTERVAL_SECONDS - (now - _LAST_CALL)
        if wait > 0:
            await asyncio.sleep(wait)
        _LAST_CALL = time.monotonic()


async def _nominatim(client, q):
    await _throttle()
    response = await client.get(
        NOMINATIM_URL,
        params={"q": q, "format": "json", "limit": FETCH_LIMIT, "addressdetails": 1},
        headers={"User-Agent": USER_AGENT, "Accept-Language": "vi,en;q=0.8"},
        timeout=TIMEOUT,
        follow_redirects=False,
    )
    if response.status_code != 200:
        return []
    return _rows_from_body(response.json())


def _retry_query(query, city):
    place = _clean(query)
    token = _clean(CITY_SPLIT.split(_clean(city, 80) or "")[0], 80) if city else ""
    if not place or not token or token.casefold() in place.casefold():
        return ""
    return f"{place}, {token}"


async def search_places(query, city, client: httpx.AsyncClient, provider: str = ""):
    del provider
    place = _clean(query)
    if len(place) < MIN_QUERY_LENGTH:
        return _empty_payload()
    key = (place.casefold(), _clean(city, 80).casefold())
    cached = _CACHE.get(key)
    now = time.monotonic()
    if cached and now - cached[0] < CACHE_TTL_SECONDS:
        return cached[1]
    payload = _empty_payload()
    try:
        rows = await _nominatim(client, place)
        retry = _retry_query(place, city)
        if retry:
            extra = await _nominatim(client, retry)
            seen = {(round(item["lat"], 6), round(item["lng"], 6)) for item in rows}
            for item in extra:
                stamp = (round(item["lat"], 6), round(item["lng"], 6))
                if stamp in seen:
                    continue
                seen.add(stamp)
                rows.append(item)
        payload = {"suggestions": rows[:MAX_RESULTS], "provider": "nominatim", "unavailable": False}
    except (httpx.HTTPError, httpx.InvalidURL, TypeError, ValueError, KeyError):
        payload = _empty_payload(unavailable=True)
    if not payload.get("unavailable"):
        _CACHE[key] = (now, payload)
    return payload
