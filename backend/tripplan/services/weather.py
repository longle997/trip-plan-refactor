"""Open-Meteo geocoding and hourly forecast for itinerary weather hints."""
from __future__ import annotations

import time
from datetime import date, timedelta

import httpx

GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search'
FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
HISTORICAL_FORECAST_URL = 'https://historical-forecast-api.open-meteo.com/v1/forecast'
ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive'
TIMEOUT = 5.0
CACHE_TTL_SECONDS = 30 * 60
MAX_LOCATION_LENGTH = 160
HOURLY_VARS = 'temperature_2m,weather_code,precipitation_probability'
ARCHIVE_HOURLY_VARS = 'temperature_2m,weather_code'

WMO_LABELS = {
    0: ('Nắng', 'sun'),
    1: ('Nắng', 'sun'),
    2: ('Mây', 'cloud'),
    3: ('Nhiều mây', 'cloud'),
    45: ('Sương mù', 'cloud'),
    48: ('Sương mù', 'cloud'),
    51: ('Mưa phùn', 'cloud'),
    53: ('Mưa phùn', 'cloud'),
    55: ('Mưa phùn', 'cloud'),
    56: ('Mưa phùn', 'cloud'),
    57: ('Mưa phùn', 'cloud'),
    61: ('Mưa', 'cloud'),
    63: ('Mưa', 'cloud'),
    65: ('Mưa', 'cloud'),
    66: ('Mưa', 'cloud'),
    67: ('Mưa', 'cloud'),
    71: ('Tuyết', 'cloud'),
    73: ('Tuyết', 'cloud'),
    75: ('Tuyết', 'cloud'),
    77: ('Tuyết', 'cloud'),
    80: ('Mưa', 'cloud'),
    81: ('Mưa', 'cloud'),
    82: ('Mưa', 'cloud'),
    85: ('Tuyết', 'cloud'),
    86: ('Tuyết', 'cloud'),
    95: ('Dông', 'cloud'),
    96: ('Dông', 'cloud'),
    99: ('Dông', 'cloud'),
}

_CACHE: dict[tuple[str, str, str], tuple[float, dict]] = {}


def clear_cache():
    _CACHE.clear()


def empty_weather(place='', when=''):
    return {'place': place, 'date': when, 'hours': []}


def _parse_date(value):
    try:
        return date.fromisoformat((value or '').strip())
    except ValueError:
        return None


def _clean_location(value):
    place = ' '.join((value or '').split())
    if len(place) < 2 or len(place) > MAX_LOCATION_LENGTH:
        return ''
    return place


def _hour_label(value):
    if not isinstance(value, str) or 'T' not in value:
        return None
    clock = value.split('T', 1)[1]
    if len(clock) < 5 or clock[2] != ':':
        return None
    return clock[:5]


def _wmo(code):
    try:
        parsed = int(code)
    except (TypeError, ValueError):
        return 'Mây', 'cloud'
    return WMO_LABELS.get(parsed, ('Mây', 'cloud'))


def _probability(value):
    try:
        if value is None:
            return None
        return max(0, min(100, int(round(float(value)))))
    except (TypeError, ValueError):
        return None


def _temperature(value):
    try:
        return int(round(float(value)))
    except (TypeError, ValueError):
        return None


def format_summary(temperature_c, label, precipitation_probability):
    wet = precipitation_probability is not None and precipitation_probability >= 20
    condition = f'Mưa {precipitation_probability}%' if wet else label
    return f'{temperature_c}°C · {condition}'


def _serialize_hours(payload):
    hourly = payload.get('hourly') if isinstance(payload, dict) else None
    if not isinstance(hourly, dict):
        return []
    times = hourly.get('time') or []
    temps = hourly.get('temperature_2m') or []
    codes = hourly.get('weather_code') or []
    rain = hourly.get('precipitation_probability') or []
    hours = []
    for index, stamp in enumerate(times):
        hour = _hour_label(stamp)
        temperature = _temperature(temps[index] if index < len(temps) else None)
        if not hour or temperature is None:
            continue
        label, icon = _wmo(codes[index] if index < len(codes) else None)
        chance = _probability(rain[index] if index < len(rain) else None)
        hours.append({
            'hour': hour,
            'temperatureC': temperature,
            'code': int(codes[index]) if index < len(codes) and codes[index] is not None else None,
            'label': label,
            'icon': icon,
            'precipitationProbability': chance,
            'summary': format_summary(temperature, label, chance),
        })
    return hours


async def _get_json(client, url, params):
    response = await client.get(url, params=params, timeout=TIMEOUT, follow_redirects=False)
    if response.status_code != 200:
        return None
    try:
        body = response.json()
    except ValueError:
        return None
    return body if isinstance(body, dict) else None


async def _geocode(client, location):
    body = await _get_json(client, GEOCODE_URL, {
        'name': location,
        'count': 1,
        'language': 'vi',
        'format': 'json',
    })
    results = body.get('results') if body else None
    if not results:
        return None
    first = results[0]
    try:
        latitude = float(first['latitude'])
        longitude = float(first['longitude'])
    except (KeyError, TypeError, ValueError):
        return None
    name = str(first.get('name') or location)
    return latitude, longitude, name


def _forecast_endpoint(when):
    today = date.today()
    if when < today - timedelta(days=1):
        return HISTORICAL_FORECAST_URL
    return FORECAST_URL


async def _hourly_forecast(client, latitude, longitude, when):
    params = {
        'latitude': latitude,
        'longitude': longitude,
        'hourly': HOURLY_VARS,
        'timezone': 'auto',
        'start_date': when.isoformat(),
        'end_date': when.isoformat(),
    }
    urls = []
    for url in (_forecast_endpoint(when), FORECAST_URL, HISTORICAL_FORECAST_URL):
        if url not in urls:
            urls.append(url)
    for url in urls:
        body = await _get_json(client, url, params)
        hours = _serialize_hours(body or {})
        if hours:
            return hours
    archive = await _get_json(client, ARCHIVE_URL, {
        **params,
        'hourly': ARCHIVE_HOURLY_VARS,
    })
    return _serialize_hours(archive or {})


async def day_weather(when, location, client: httpx.AsyncClient, city=''):
    parsed = _parse_date(when)
    place = _clean_location(location)
    fallback = _clean_location(city)
    if parsed is None or not place:
        return empty_weather(place, (when or '').strip())
    key = (parsed.isoformat(), place.casefold(), fallback.casefold())
    cached = _CACHE.get(key)
    now = time.monotonic()
    if cached and now - cached[0] < CACHE_TTL_SECONDS:
        return cached[1]
    try:
        geo = await _geocode(client, place)
        if geo is None and fallback and fallback.casefold() != place.casefold():
            geo = await _geocode(client, fallback)
        if geo is None:
            result = empty_weather(place, parsed.isoformat())
        else:
            latitude, longitude, name = geo
            hours = await _hourly_forecast(client, latitude, longitude, parsed)
            result = {'place': name, 'date': parsed.isoformat(), 'hours': hours}
    except (httpx.HTTPError, httpx.InvalidURL, TypeError, ValueError, KeyError):
        result = empty_weather(place, parsed.isoformat())
    _CACHE[key] = (now, result)
    return result
