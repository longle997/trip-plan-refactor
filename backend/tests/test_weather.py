import unittest
from datetime import date, timedelta
from urllib.parse import urlsplit

import httpx

from tripplan.services import weather
from tripplan.services.weather import day_weather, format_summary


class WeatherSummaryTests(unittest.TestCase):
    def test_summary_is_icon_ready_temp_and_rain_when_known(self):
        self.assertEqual(format_summary(26, 20), "26°C · Mưa 20%")
        self.assertEqual(format_summary(29, 5), "29°C · Mưa 5%")
        self.assertEqual(format_summary(22, 10), "22°C · Mưa 10%")
        self.assertEqual(format_summary(20, None), "20°C")
        self.assertNotIn("Nắng", format_summary(29, 5))
        self.assertNotIn("Mây", format_summary(22, 10))


class WeatherClientTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        weather.clear_cache()
        self.calls = []

        def handler(request):
            self.calls.append(str(request.url))
            host = request.url.host
            if host == "geocoding-api.open-meteo.com":
                name = request.url.params.get("name")
                if name in ("missing-place", "missing-city"):
                    return httpx.Response(200, json={"results": []})
                if name == "broken-geo":
                    return httpx.Response(500)
                if name == "Đà Lạt":
                    return httpx.Response(200, json={"results": [{
                        "name": "Đà Lạt", "latitude": 11.94646, "longitude": 108.44193,
                    }]})
                return httpx.Response(200, json={"results": [{
                    "name": "Shibuya", "latitude": 35.6619, "longitude": 139.7041,
                }]})
            if host in ("api.open-meteo.com", "historical-forecast-api.open-meteo.com", "archive-api.open-meteo.com"):
                return httpx.Response(200, json={
                    "hourly": {
                        "time": ["2026-07-18T10:00", "2026-07-18T14:00", "2026-07-18T19:00"],
                        "temperature_2m": [26.4, 29.1, 22.0],
                        "weather_code": [61, 0, 2],
                        "precipitation_probability": [20, 5, 10],
                    }
                })
            return httpx.Response(404)

        self.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))

    async def asyncTearDown(self):
        await self.http.aclose()
        weather.clear_cache()

    async def test_hourly_forecast_includes_icon_temperature_and_rain(self):
        result = await day_weather("2026-07-18", "Shibuya", self.http)
        self.assertEqual(result["place"], "Shibuya")
        hour = result["hours"][0]
        self.assertEqual(hour["hour"], "10:00")
        self.assertEqual(hour["temperatureC"], 26)
        self.assertEqual(hour["icon"], "cloud")
        self.assertEqual(hour["label"], "Mưa")
        self.assertEqual(hour["precipitationProbability"], 20)
        self.assertEqual(hour["summary"], "26°C · Mưa 20%")
        self.assertEqual(result["hours"][1]["icon"], "sun")
        self.assertEqual(result["hours"][1]["summary"], "29°C · Mưa 5%")
        self.assertEqual(result["hours"][2]["summary"], "22°C · Mưa 10%")
        self.assertTrue(all("open-meteo.com" in url for url in self.calls))

    async def test_past_dates_use_historical_forecast(self):
        past = (date.today() - timedelta(days=10)).isoformat()
        await day_weather(past, "Shibuya", self.http)
        self.assertTrue(any("historical-forecast-api.open-meteo.com" in url for url in self.calls))

    async def test_fail_closed_when_geocode_misses(self):
        missing = await day_weather("2026-07-18", "missing-place", self.http)
        self.assertEqual(missing, {"place": "missing-place", "date": "2026-07-18", "hours": []})
        weather.clear_cache()
        broken = await day_weather("2026-07-18", "broken-geo", self.http)
        self.assertEqual(broken["hours"], [])
        self.assertEqual(urlsplit(self.calls[-1]).hostname, "geocoding-api.open-meteo.com")
