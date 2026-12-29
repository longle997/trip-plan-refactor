from datetime import date as Date
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from .common import RequestModel
from .itinerary import ActivityTitle, DayPart, ItineraryMode, TimeText, TripTitle

CONTRACT_VERSION = "0.1.0"
CATEGORIES = ("cafe", "food", "attraction", "lodging", "market", "nature", "other")
ERROR_CODES = (
    "VALIDATION_ERROR",
    "NOT_FOUND_OR_FORBIDDEN",
    "APPROVAL_REQUIRED",
    "STALE_DRAFT",
    "OPERATION_PENDING",
    "PROVIDER_UNAVAILABLE",
)
Category = Literal["cafe", "food", "attraction", "lodging", "market", "nature", "other"]
DraftState = Literal["draft", "awaiting_approval", "approved", "cancelled", "expired", "consumed"]
OperationState = Literal["pending", "succeeded", "retryable", "failed"]


class AgentError(Exception):
    def __init__(self, code: str, detail: str):
        super().__init__(detail)
        self.code = code
        self.detail = detail


class LocationSource(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    kind: Literal["curated", "vietmap", "nominatim"]
    provider: str | None = None
    provider_id: str | None = Field(default=None, alias="providerId")
    attribution: str | None = None
    verified_at: Date | None = Field(default=None, alias="verifiedAt")


class Location(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    id: str
    name: str
    category: Category
    city: str
    lat: float | None = None
    lng: float | None = None
    map_url: str | None = Field(default=None, alias="mapUrl")
    source: LocationSource
    estimated_price_vnd: int | None = Field(default=None, alias="estimatedPriceVnd")
    opening_hours: str | None = Field(default=None, alias="openingHours")
    tags: list[str] = Field(default_factory=list)
    popularity_score: float | None = Field(default=None, alias="popularityScore")
    popularity_basis: str | None = Field(default=None, alias="popularityBasis")
    active: bool = True


class AgentActivity(RequestModel):
    model_config = ConfigDict(populate_by_name=True)
    title: ActivityTitle
    time: TimeText = ""
    location: Annotated[str, StringConstraints(max_length=200, pattern=r"^[^\x00]*$")] = ""
    notes: Annotated[str, StringConstraints(max_length=2000, pattern=r"^[^\x00]*$")] = ""
    lat: float | None = None
    lng: float | None = None
    map_url: Annotated[str, StringConstraints(max_length=500, pattern=r"^[^\x00]*$")] = Field(default="", alias="mapUrl")
    day_part: DayPart | None = Field(default=None, alias="dayPart")
    location_id: Annotated[str, StringConstraints(max_length=80)] | None = Field(default=None, alias="locationId")

    @model_validator(mode="after")
    def validate_pin(self) -> Self:
        if (self.lat is None) != (self.lng is None):
            raise ValueError("A place pin needs both latitude and longitude.")
        if self.lat is not None and not (-90 <= self.lat <= 90 and -180 <= self.lng <= 180):
            raise ValueError("Place pin coordinates are out of range.")
        return self


class AgentDay(RequestModel):
    date: Date | None = None
    activities: list[AgentActivity] = Field(max_length=12)


class ItineraryDraft(RequestModel):
    model_config = ConfigDict(populate_by_name=True)
    title: TripTitle
    start_date: Date | None = Field(default=None, alias="startDate")
    end_date: Date | None = Field(default=None, alias="endDate")
    itinerary_mode: ItineraryMode = Field(default="grouped", alias="itineraryMode")
    days: list[AgentDay] = Field(min_length=1, max_length=14)

    @model_validator(mode="after")
    def validate_range(self) -> Self:
        total = sum(len(day.activities) for day in self.days)
        if total > 80:
            raise ValueError("A draft may include up to 80 activities.")
        dated = [day.date for day in self.days if day.date is not None]
        if dated and len(dated) != len(self.days):
            raise ValueError("Mix dated and undated days in one draft.")
        if len(set(dated)) != len(dated):
            raise ValueError("Each day date may appear only once.")
        if self.end_date is None:
            return self
        if self.start_date is None:
            raise ValueError("An end date requires a start date.")
        length = (self.end_date - self.start_date).days + 1
        if not 1 <= length <= 14:
            raise ValueError("A plugin trip must span 1 to 14 calendar days.")
        if dated and (min(dated) < self.start_date or max(dated) > self.end_date):
            raise ValueError("Activity dates must fall inside the trip span.")
        return self


class DraftDecision(RequestModel):
    approve: bool


class LocationSearch(RequestModel):
    destination: Annotated[str, StringConstraints(min_length=1, max_length=80)]
    query: Annotated[str, StringConstraints(max_length=160)] = ""
    category: Category | None = None
    preferred_tags: list[Annotated[str, StringConstraints(max_length=40)]] = Field(
        default_factory=list, max_length=8, alias="preferredTags",
    )
    limit: int = Field(default=5, ge=1, le=20)
    cursor: str | None = None


class LocationLookup(RequestModel):
    id: Annotated[str, StringConstraints(min_length=1, max_length=80)]


class RouteEstimate(RequestModel):
    pins: list[str] = Field(min_length=2, max_length=40)
    profile: Literal["driving", "bike", "foot"] = "driving"


class TripListQuery(RequestModel):
    limit: int = Field(default=20, ge=1, le=50)
    cursor: str | None = None


class TripLookup(RequestModel):
    trip_id: UUID = Field(alias="tripId")


class PrepareDraft(RequestModel):
    itinerary: ItineraryDraft
    draft_id: UUID | None = Field(default=None, alias="draftId")


class DraftLookup(RequestModel):
    draft_id: UUID = Field(alias="draftId")


class CreateTripCommit(RequestModel):
    draft_id: UUID = Field(alias="draftId")
    revision: int = Field(ge=1)
    operation_id: UUID = Field(alias="operationId")


class OperationLookup(RequestModel):
    operation_id: UUID = Field(alias="operationId")


class ConsentRequest(RequestModel):
    client_id: Annotated[str, StringConstraints(min_length=1, max_length=200)] = Field(alias="clientId")
    redirect_uri: Annotated[str, StringConstraints(min_length=1, max_length=500)] = Field(alias="redirectUri")
    code_challenge: Annotated[str, StringConstraints(min_length=43, max_length=128)] = Field(alias="codeChallenge")
    state: Annotated[str, StringConstraints(max_length=500)] = ""
    resource: Annotated[str, StringConstraints(max_length=500)] | None = None
    scope: Annotated[str, StringConstraints(max_length=200)] = "profile trips.read trips.write"
    approve: bool = True


def ok_envelope(**fields: object) -> dict:
    return {"status": "ok", "contractVersion": CONTRACT_VERSION, **fields}


def error_envelope(code: str, detail: str) -> dict:
    return {"status": "error", "contractVersion": CONTRACT_VERSION, "code": code, "detail": detail}
