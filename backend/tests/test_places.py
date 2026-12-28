import os
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, quote, urlparse

import httpx

from tripplan.services import places
from tripplan.services.places import place_details, search_places


def _json(lat, lon, name):
    return {"display_name": name, "lat": str(lat), "lon": str(lon)}


class PlaceSearchTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        places.clear_cache()
        places.MIN_INTERVAL_SECONDS = 0
        self.calls = []
        self.env = {
            "VIETMAP_ENABLED": "false",
            "VIETMAP_API_KEY": "",
        }

        def handler(request):
            self.calls.append(str(request.url))
            host = request.url.host
            if host == "geocoding-api.open-meteo.com":
                name = request.url.params.get("name") or ""
                if "Đà Lạt" in name or "Da Lat" in name:
                    return httpx.Response(200, json={"results": [{
                        "latitude": 11.9404, "longitude": 108.4583, "country_code": "VN", "name": "Đà Lạt",
                    }]})
                if "Tokyo" in name:
                    return httpx.Response(200, json={"results": [{
                        "latitude": 35.6762, "longitude": 139.6503, "country_code": "JP", "name": "Tokyo",
                    }]})
                return httpx.Response(200, json={"results": []})
            if host == "maps.vietmap.vn":
                if request.url.path.endswith("/autocomplete/v4"):
                    text = request.url.params.get("text") or ""
                    self.assertEqual(request.url.params.get("display_type"), "5")
                    self.assertTrue(request.url.params.get("apikey"))
                    if text.lower().startswith("puppy farm") and "đà lạt" not in text.casefold() and "da lat" not in text.casefold():
                        return httpx.Response(200, json=[{
                            "ref_id": "auto:puppy-vinhlong",
                            "name": "Puppy Farm",
                            "address": "Vĩnh Long, Việt Nam",
                            "display": "Puppy Farm, Vĩnh Long",
                            "distance": 900,
                        }])
                    if "Puppy Farm" in text:
                        return httpx.Response(200, json=[{
                            "ref_id": "auto:puppy-dalat",
                            "name": "Puppy Farm",
                            "address": "Đà Lạt, Lâm Đồng",
                            "display": "Puppy Farm, Đà Lạt, Lâm Đồng",
                            "distance": 4.2,
                        }])
                    if request.url.params.get("apikey") == "quota":
                        return httpx.Response(429, text="limited")
                    return httpx.Response(200, json=[{
                        "ref_id": "auto:the-villa",
                        "name": "Thé Villa",
                        "address": "Đà Lạt, Lâm Đồng",
                        "display": "Thé Villa, Đà Lạt, Lâm Đồng",
                        "distance": 1.1,
                    }])
                if request.url.path.endswith("/place/v4"):
                    ref = request.url.params.get("refid") or ""
                    if ref == "auto:the-villa":
                        return httpx.Response(200, json={
                            "name": "Thé Villa",
                            "display": "Thé Villa, Đà Lạt",
                            "address": "Đà Lạt",
                            "lat": 11.9416,
                            "lng": 108.4383,
                        })
                    return httpx.Response(404)
                return httpx.Response(404)
            if host == "nominatim.openstreetmap.org":
                query = request.url.params.get("q") or ""
                self.assertEqual(request.url.params.get("addressdetails"), "1")
                self.assertIsNone(request.url.params.get("viewbox"))
                if query == "sakura house, Tokyo & Kyoto":
                    return httpx.Response(200, json=[])
                if query in {"sakura house, Tokyo", "sakura house Tokyo"}:
                    return httpx.Response(200, json=[_json(35.703425, 139.7089058, "SAKURA HOUSE, Shinjuku, Tokyo, Japan")])
                if query == "sakura house":
                    return httpx.Response(200, json=[
                        _json(35.703425, 139.7089058, "SAKURA HOUSE, Shinjuku, Tokyo, Japan"),
                        _json(-37.86915, 145.243127, "Sakura House, Melbourne, Australia"),
                    ])
                if "Thé Villa" in query:
                    if "Đà Lạt" in query or "Da Lat" in query:
                        return httpx.Response(200, json=[_json(11.9416, 108.4383, "Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam")])
                    return httpx.Response(200, json=[_json(18.2528895, -76.8605232, "The Villa, Saint Mary, Jamaica")])
                return httpx.Response(200, json=[])
            return httpx.Response(404)

        self.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        self._env_patch = patch.dict(os.environ, self.env, clear=False)
        self._env_patch.start()

    async def asyncTearDown(self):
        self._env_patch.stop()
        await self.http.aclose()
        places.clear_cache()
        places.MIN_INTERVAL_SECONDS = 1.0

    def _vietmap_hosts(self):
        return [url for url in self.calls if "maps.vietmap.vn" in url]

    def _nominatim_hosts(self):
        return [url for url in self.calls if "nominatim.openstreetmap.org" in url]

    async def test_city_bias_and_limit(self):
        body = await search_places("Thé Villa", "Đà Lạt", self.http)
        rows = body["suggestions"]
        self.assertGreaterEqual(len(rows), 1)
        self.assertLessEqual(len(rows), 5)
        self.assertEqual(rows[0]["name"], "Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam")
        self.assertEqual(rows[0]["lat"], 11.9416)
        self.assertIn("maps/search/?api=1&query=", rows[0]["map"])
        self.assertIn("Th%C3%A9%20Villa", rows[0]["map"])
        self.assertNotIn("11.9416,108.4383", rows[0]["map"])
        self.assertTrue(self._nominatim_hosts())
        self.assertFalse(self._vietmap_hosts())
        first = len(self.calls)
        await search_places("Thé Villa", "Đà Lạt", self.http)
        self.assertEqual(len(self.calls), first)

    def test_maps_query_uniquely_identifies_pick(self):
        villa = places._pin_map(11.9416, 108.4383, "Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam")
        self.assertIn("Th%C3%A9%20Villa", villa)
        self.assertIn("Vietnam", villa)
        self.assertNotIn("11.9416,108.4383", villa)
        cafe = places._pin_map(
            35.7099582, 139.5070495,
            "Cafe, 武蔵野の道, Sakuracho 3, Sakuracho, Koganei, Tokyo, 184-0005, Nhật Bản",
        )
        self.assertEqual(
            cafe,
            "https://www.google.com/maps/search/?api=1&query="
            + quote("Sakuracho 3, Sakuracho, Koganei, Tokyo, 184-0005, Japan"),
        )

    async def test_compound_trip_title_does_not_empty_sakura_house(self):
        body = await search_places("sakura house", "Tokyo & Kyoto", self.http)
        self.assertEqual(body["suggestions"][0]["name"], "SAKURA HOUSE, Shinjuku, Tokyo, Japan")
        queries = [parse_qs(urlparse(url).query).get("q", [""])[0] for url in self._nominatim_hosts()]
        self.assertIn("sakura house", queries)
        self.assertNotIn("sakura house, Tokyo & Kyoto", queries)
        self.assertFalse(self._vietmap_hosts())

    async def test_empty_query_hides_suggestions(self):
        empty = await search_places("abc", "", self.http)
        self.assertEqual(empty["suggestions"], [])
        self.assertEqual(self.calls, [])

    def test_destination_retry_skips_compound_city_and_existing_name(self):
        self.assertEqual(places.destination_retry_query("sakura house", "Tokyo & Kyoto"), "sakura house, Tokyo")
        self.assertEqual(places.destination_retry_query("Thé Villa", "Đà Lạt"), "Thé Villa, Đà Lạt")
        self.assertEqual(places.destination_retry_query("Shibuya Tokyo", "Tokyo"), "")

    async def test_vietnam_uses_vietmap_when_enabled(self):
        self.env["VIETMAP_ENABLED"] = "true"
        self.env["VIETMAP_API_KEY"] = "test-key"
        with patch.dict(os.environ, self.env, clear=False):
            body = await search_places("Thé Villa", "Đà Lạt", self.http)
        self.assertEqual(body["provider"], "vietmap")
        self.assertEqual(body["suggestions"][0]["ref"], "auto:the-villa")
        self.assertNotIn("lat", body["suggestions"][0])
        self.assertTrue(self._vietmap_hosts())
        self.assertFalse(self._nominatim_hosts())
        self.assertTrue(any("/autocomplete/v4" in url for url in self._vietmap_hosts()))
        self.assertFalse(any("/place/v4" in url for url in self.calls))

    async def test_international_never_calls_vietmap(self):
        self.env["VIETMAP_ENABLED"] = "true"
        self.env["VIETMAP_API_KEY"] = "test-key"
        with patch.dict(os.environ, self.env, clear=False):
            body = await search_places("sakura house", "Tokyo", self.http)
        self.assertEqual(body["provider"], "nominatim")
        self.assertFalse(self._vietmap_hosts())
        self.assertTrue(self._nominatim_hosts())

    async def test_vietmap_429_falls_back_to_nominatim(self):
        self.env["VIETMAP_ENABLED"] = "true"
        self.env["VIETMAP_API_KEY"] = "quota"
        with patch.dict(os.environ, self.env, clear=False):
            body = await search_places("Thé Villa", "Đà Lạt", self.http)
        self.assertEqual(body["provider"], "nominatim")
        self.assertTrue(self._vietmap_hosts())
        self.assertTrue(self._nominatim_hosts())

    async def test_one_destination_retry_when_first_page_has_no_local_hit(self):
        self.env["VIETMAP_ENABLED"] = "true"
        self.env["VIETMAP_API_KEY"] = "test-key"
        with patch.dict(os.environ, self.env, clear=False):
            body = await search_places("Puppy Farm", "Đà Lạt", self.http)
        texts = [parse_qs(urlparse(url).query).get("text", [""])[0] for url in self._vietmap_hosts() if "/autocomplete/v4" in url]
        self.assertEqual(texts.count("Puppy Farm"), 1)
        self.assertEqual(texts.count("Puppy Farm, Đà Lạt"), 1)
        self.assertEqual(body["suggestions"][0]["ref"], "auto:puppy-dalat")

    async def test_place_details_only_on_explicit_lookup(self):
        self.env["VIETMAP_ENABLED"] = "true"
        self.env["VIETMAP_API_KEY"] = "test-key"
        with patch.dict(os.environ, self.env, clear=False):
            search = await search_places("Thé Villa", "Đà Lạt", self.http)
            self.assertFalse(any("/place/v4" in url for url in self.calls))
            details = await place_details(search["suggestions"][0]["ref"], self.http)
        self.assertEqual(details["lat"], 11.9416)
        self.assertEqual(details["lng"], 108.4383)
        self.assertIn("Th%C3%A9%20Villa", details["map"])
        self.assertNotIn("11.9416,108.4383", details["map"])
        self.assertEqual(sum("/place/v4" in url for url in self.calls), 1)

    async def test_details_stay_off_when_vietmap_disabled(self):
        details = await place_details("auto:the-villa", self.http)
        self.assertIsNone(details)
        self.assertFalse(self._vietmap_hosts())

    async def test_forced_nominatim_skips_vietmap_on_vietnam_trip(self):
        self.env["VIETMAP_ENABLED"] = "true"
        self.env["VIETMAP_API_KEY"] = "test-key"
        with patch.dict(os.environ, self.env, clear=False):
            body = await search_places("Thé Villa", "Đà Lạt", self.http, "nominatim")
        self.assertEqual(body["provider"], "nominatim")
        self.assertFalse(self._vietmap_hosts())

    async def test_accent_fold_treats_da_lat_as_local(self):
        self.assertTrue(places._is_local(
            {"name": "Puppy Farm", "address": "Da Lat, Lam Dong"},
            {"name": "Đà Lạt", "lat": 11.94, "lng": 108.45},
        ))

    def test_browser_never_sees_vietmap_key_name(self):
        from pathlib import Path
        source = Path(places.__file__).read_text()
        self.assertNotIn("VITE_VIETMAP", source)
