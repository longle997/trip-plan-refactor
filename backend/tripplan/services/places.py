"""Place suggestions for Địa điểm pickers. Never used for km.

Vietmap Autocomplete + Place Details when the trip city is Vietnam and the
flag is on. Nominatim covers international trips and the Vietnam fallback.
The API key stays in process environment and is never returned.
"""
from __future__ import annotations

import asyncio
import math
import os
import re
import time
import unicodedata
from urllib.parse import quote

import httpx

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
VIETMAP_AUTOCOMPLETE_URL = "https://maps.vietmap.vn/api/autocomplete/v4"
VIETMAP_PLACE_URL = "https://maps.vietmap.vn/api/place/v4"
GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
USER_AGENT = "TripPlan/1.0 (https://github.com/longle997/trip-plan-refactor)"
TIMEOUT = 5.0
FETCH_LIMIT = 10
MIN_INTERVAL_SECONDS = 1.0
CACHE_TTL_SECONDS = 5 * 60
DESTINATION_TTL_SECONDS = 30 * 60
LOCAL_KM = 80
MIN_QUERY_LENGTH = 4
MAX_RESULTS = 5
CITY_SPLIT = re.compile(r"\s*(?:[&/|,+]| and | và )\s*", re.IGNORECASE)
_COORD_PAIR = re.compile(r"^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$")
_CJK_ONLY = re.compile(r"^[\u3000-\u9FFF\u3040-\u30FF\uFF00-\uFFEF\uAC00-\uD7AF\s·・]+$")
_GENERIC_AMENITY = {
    "cafe", "café", "coffee", "coffee shop", "restaurant", "hotel", "hostel", "motel",
    "bar", "pub", "bakery", "parking", "park", "shop", "store", "supermarket",
    "convenience", "convenience store", "bank", "atm", "school", "hospital", "clinic",
    "pharmacy", "station", "bus stop", "toilet", "restroom", "bench", "kiosk",
    "museum", "library", "church", "temple", "shrine", "garden", "playground",
    "gym", "spa", "market", "mall", "fast food", "food court", "guest house", "guesthouse",
}
_COUNTRY_ALIASES = (
    (re.compile(r"\bNhật Bản\b", re.IGNORECASE), "Japan"),
    (re.compile(r"\bViệt Nam\b", re.IGNORECASE), "Vietnam"),
    (re.compile(r"\bHàn Quốc\b", re.IGNORECASE), "South Korea"),
    (re.compile(r"\bTrung Quốc\b", re.IGNORECASE), "China"),
    (re.compile(r"\bThái Lan\b", re.IGNORECASE), "Thailand"),
    (re.compile(r"\bĐài Loan\b", re.IGNORECASE), "Taiwan"),
    (re.compile(r"\bHồng Kông\b", re.IGNORECASE), "Hong Kong"),
)

_CACHE: dict[tuple[str, str, str], tuple[float, dict]] = {}
_DESTINATION_CACHE: dict[str, tuple[float, dict]] = {}
_LOCK = asyncio.Lock()
_LAST_CALL = 0.0


def clear_cache():
    _CACHE.clear()
    _DESTINATION_CACHE.clear()


def _flag(name, default="false"):
    return os.getenv(name, default).strip().lower() in {"1", "true", "yes", "on"}


def _float_env(name, default):
    try:
        return float(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return default


def vietmap_timeout():
    return max(1.0, _float_env("VIETMAP_TIMEOUT_SECONDS", 4))


def vietmap_api_key():
    return os.getenv("VIETMAP_API_KEY", "").strip()


def vietmap_enabled():
    return _flag("VIETMAP_ENABLED") and bool(vietmap_api_key())


def _clean(value, maximum=160, minimum=1):
    text = " ".join(str(value or "").split())
    return text[:maximum] if len(text) >= minimum else ""


def _fold(value):
    text = str(value or "").replace("đ", "d").replace("Đ", "d")
    stripped = "".join(
        char for char in unicodedata.normalize("NFD", text.casefold())
        if unicodedata.category(char) != "Mn"
    )
    return " ".join(stripped.split())


def city_tokens(city):
    raw = _clean(city, 80)
    if not raw:
        return []
    parts = [part for part in (_clean(item, 80) for item in CITY_SPLIT.split(raw)) if part]
    tokens = []
    seen = set()
    for part in parts or [raw]:
        key = _fold(part)
        if key in seen:
            continue
        seen.add(key)
        tokens.append(part)
    return tokens


def destination_retry_query(query, city):
    place = _clean(query)
    token = (city_tokens(city) or [""])[0]
    if not place or not token:
        return ""
    if _fold(token) in _fold(place):
        return ""
    return f"{place}, {token}"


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


def _haversine_km(lat1, lng1, lat2, lng2):
    radius = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    )
    return 2 * radius * math.asin(math.sqrt(min(1.0, a)))


def _empty_payload(provider="", unavailable=False):
    return {"suggestions": [], "provider": provider, "unavailable": bool(unavailable)}


def _display_of(item):
    return " ".join(filter(None, [
        str(item.get("name") or "").strip(),
        str(item.get("address") or "").strip(),
        str(item.get("display") or "").strip(),
    ]))


def _is_local(item, destination):
    city = destination.get("name") or ""
    if city and _fold(city) in _fold(_display_of(item)):
        return True
    focus = destination.get("lat"), destination.get("lng")
    lat, lng = item.get("lat"), item.get("lng")
    if None not in focus and isinstance(lat, (int, float)) and isinstance(lng, (int, float)):
        return _haversine_km(focus[0], focus[1], lat, lng) <= LOCAL_KM
    distance = item.get("distance")
    if isinstance(distance, (int, float)) and distance <= LOCAL_KM:
        return True
    return False


class VietmapUnavailable(Exception):
    """Vietmap could not be used; callers may fall back to Nominatim."""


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


def _rows_from_vietmap(body):
    rows = body if isinstance(body, list) else []
    results = []
    seen = set()
    for item in rows:
        if not isinstance(item, dict):
            continue
        ref = str(item.get("ref_id") or "").strip()
        name = _clean(item.get("name") or item.get("display") or item.get("address") or "", 160)
        address = _clean(item.get("address") or item.get("display") or "", 160)
        if not name or not ref or ref in seen:
            continue
        seen.add(ref)
        row = {"name": name, "address": address, "ref": ref, "provider": "vietmap"}
        distance = item.get("distance")
        if isinstance(distance, (int, float)):
            row["distance"] = distance
        results.append(row)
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


async def _vietmap_autocomplete(client, query, destination):
    key = vietmap_api_key()
    if not key:
        raise VietmapUnavailable("missing-key")
    params = {"apikey": key, "text": query, "display_type": "5"}
    lat, lng = destination.get("lat"), destination.get("lng")
    if isinstance(lat, (int, float)) and isinstance(lng, (int, float)):
        params["focus"] = f"{lat},{lng}"
    try:
        response = await client.get(
            VIETMAP_AUTOCOMPLETE_URL,
            params=params,
            timeout=vietmap_timeout(),
            follow_redirects=False,
        )
    except (httpx.HTTPError, httpx.InvalidURL) as error:
        raise VietmapUnavailable("network") from error
    if response.status_code in {401, 423, 429} or response.status_code >= 500:
        raise VietmapUnavailable(f"http-{response.status_code}")
    if response.status_code != 200:
        raise VietmapUnavailable(f"http-{response.status_code}")
    try:
        body = response.json()
    except ValueError as error:
        raise VietmapUnavailable("invalid-json") from error
    return _rows_from_vietmap(body)[:MAX_RESULTS]


async def _vietmap_details(client, refid):
    key = vietmap_api_key()
    ref = _clean(refid, 500)
    if not key or not ref:
        return None
    try:
        response = await client.get(
            VIETMAP_PLACE_URL,
            params={"apikey": key, "refid": ref},
            timeout=vietmap_timeout(),
            follow_redirects=False,
        )
    except (httpx.HTTPError, httpx.InvalidURL):
        return None
    if response.status_code != 200:
        return None
    try:
        body = response.json()
    except ValueError:
        return None
    if not isinstance(body, dict):
        return None
    try:
        lat = float(body["lat"])
        lng = float(body["lng"])
    except (KeyError, TypeError, ValueError):
        return None
    if not -90 <= lat <= 90 or not -180 <= lng <= 180:
        return None
    name = _clean(body.get("name") or body.get("display") or body.get("address") or "", 160)
    if not name:
        return None
    return {"name": name, "lat": lat, "lng": lng, "map": _pin_map(lat, lng, name), "provider": "vietmap"}


async def resolve_destination(client, city):
    token = (city_tokens(city) or [""])[0]
    empty = {"name": token, "country": "", "lat": None, "lng": None, "vietnam": False}
    if not token:
        return empty
    key = _fold(token)
    cached = _DESTINATION_CACHE.get(key)
    now = time.monotonic()
    if cached and now - cached[0] < DESTINATION_TTL_SECONDS:
        return cached[1]
    try:
        response = await client.get(
            GEOCODE_URL,
            params={"name": token, "count": 1, "language": "vi", "format": "json"},
            timeout=TIMEOUT,
            follow_redirects=False,
        )
        if response.status_code != 200:
            _DESTINATION_CACHE[key] = (now, empty)
            return empty
        body = response.json()
        results = body.get("results") if isinstance(body, dict) else None
        if not results:
            _DESTINATION_CACHE[key] = (now, empty)
            return empty
        first = results[0]
        country = str(first.get("country_code") or "").upper()
        resolved = {
            "name": token,
            "country": country,
            "lat": float(first["latitude"]),
            "lng": float(first["longitude"]),
            "vietnam": country == "VN",
        }
    except (httpx.HTTPError, httpx.InvalidURL, TypeError, ValueError, KeyError):
        resolved = empty
    _DESTINATION_CACHE[key] = (now, resolved)
    return resolved


async def _search_with(lookup, client, query, destination):
    rows = await lookup(client, query, destination)
    retry = destination_retry_query(query, destination.get("name") or "")
    if retry and not any(_is_local(item, destination) for item in rows):
        extra = await lookup(client, retry, destination)
        seen = {_fold(item.get("ref") or item.get("name") or "") for item in rows}
        for item in extra:
            stamp = _fold(item.get("ref") or item.get("name") or "")
            if stamp in seen:
                continue
            seen.add(stamp)
            rows.append(item)
    local = [item for item in rows if _is_local(item, destination)]
    other = [item for item in rows if item not in local]
    return (local + other)[:MAX_RESULTS]


async def _nominatim_lookup(client, query, destination):
    del destination
    return (await _nominatim(client, query))[:MAX_RESULTS]


async def search_places(query, city, client: httpx.AsyncClient, provider: str = ""):
    place = _clean(query)
    if len(place) < MIN_QUERY_LENGTH:
        return _empty_payload()
    requested = (provider or "").strip().lower()
    if requested not in {"", "nominatim", "vietmap"}:
        requested = ""
    destination = await resolve_destination(client, city)
    use_vietmap = requested != "nominatim" and destination.get("vietnam") and vietmap_enabled()
    cache_provider = "vietmap" if use_vietmap else "nominatim"
    if requested == "nominatim":
        cache_provider = "nominatim-forced"
    key = (place.casefold(), _clean(city, 80).casefold(), cache_provider)
    cached = _CACHE.get(key)
    now = time.monotonic()
    if cached and now - cached[0] < CACHE_TTL_SECONDS:
        return cached[1]
    payload = _empty_payload("nominatim")
    try:
        if use_vietmap:
            try:
                rows = await _search_with(_vietmap_autocomplete, client, place, destination)
                payload = {"suggestions": rows, "provider": "vietmap", "unavailable": False}
            except VietmapUnavailable:
                rows = await _search_with(_nominatim_lookup, client, place, destination)
                payload = {"suggestions": rows, "provider": "nominatim", "unavailable": False}
        else:
            rows = await _search_with(_nominatim_lookup, client, place, destination)
            payload = {"suggestions": rows, "provider": "nominatim", "unavailable": False}
    except (httpx.HTTPError, httpx.InvalidURL, TypeError, ValueError, KeyError):
        payload = _empty_payload(payload.get("provider") or "nominatim", unavailable=True)
    if not payload.get("unavailable"):
        _CACHE[key] = (now, payload)
    return payload


async def place_details(refid, client: httpx.AsyncClient):
    if not vietmap_enabled():
        return None
    return await _vietmap_details(client, refid)
