from typing import Annotated

import httpx
from fastapi import APIRouter, Query, Request

from ..services.journey import day_journey
from ..services.places import place_details, search_places
from ..services.weather import day_weather

router = APIRouter(prefix="/api")


def _maps_client(request: Request) -> httpx.AsyncClient:
    return request.app.state.maps_client


@router.get("/weather")
async def itinerary_weather(request: Request, date: str = "", location: str = "", city: str = ""):
    return await day_weather(date, location, _maps_client(request), city)


@router.get("/places/details")
async def place_lookup(request: Request, refid: str = ""):
    return await place_details(refid, _maps_client(request)) or {}


@router.get("/places")
async def place_suggestions(request: Request, q: str = "", city: str = "", provider: str = ""):
    return await search_places(q, city, _maps_client(request), provider)


@router.get("/journey")
async def itinerary_journey(
    request: Request,
    pin: Annotated[list[str], Query()] = [],
    stop: Annotated[list[str], Query()] = [],
    profile: str = "driving",
):
    del stop  # Place names must never be geocoded for km.
    return await day_journey(pin, _maps_client(request), profile)
