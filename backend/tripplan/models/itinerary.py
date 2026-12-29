from datetime import date
from typing import Annotated, Literal, Self
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from ..utils.calendar import IsoDate
from .columns import ColumnValue, ItineraryColumn
from .common import RequestModel, Revision, RevisionCheck
from .finance import Finance
from .polls import Poll
from .navigation import MAX_CUSTOM_SECTIONS, BUILTIN_SECTION_IDS, Member, MemberFields, Section, default_sections
from .workspace import SectionData

TripTitle = Annotated[str, StringConstraints(min_length=1, max_length=120, pattern=r"^[^\x00]*$")]
ActivityTitle = Annotated[str, StringConstraints(min_length=1, max_length=160, pattern=r"^[^\x00]*$")]
TimeText = Annotated[str, StringConstraints(pattern=r"^$|^([01][0-9]|2[0-3]):[0-5][0-9]$")]


ItineraryMode = Literal["grouped", "chronological"]


class TripDraft(RequestModel):
    title: TripTitle
    start_date: IsoDate | None = Field(default=None, alias="startDate")
    end_date: IsoDate | None = Field(default=None, alias="endDate")
    itinerary_mode: ItineraryMode = Field(default="grouped", alias="itineraryMode")

    @model_validator(mode="after")
    def validate_range(self) -> Self:
        if self.end_date is None:
            return self
        if self.start_date is None:
            raise ValueError("An end date requires a start date.")
        length = (self.end_date - self.start_date).days + 1
        if not 1 <= length <= 366:
            raise ValueError("A trip must span 1 to 366 calendar days.")
        return self


DayPart = Literal["morning", "afternoon", "evening"]
class ActivityDraft(RequestModel):
    model_config = ConfigDict(populate_by_name=True)
    day_part: DayPart | None = Field(default=None, alias="dayPart")
    custom_values: dict[UUID, ColumnValue] = Field(default_factory=dict, max_length=12, alias="customValues")
    title: ActivityTitle
    time: TimeText = ""
    location: Annotated[str, StringConstraints(max_length=200, pattern=r"^[^\x00]*$")] = ""
    notes: Annotated[str, StringConstraints(max_length=2000, pattern=r"^[^\x00]*$")] = ""
    lat: float | None = None
    lng: float | None = None
    map_url: Annotated[str, StringConstraints(max_length=500, pattern=r"^[^\x00]*$")] = Field(default="", alias="mapUrl")

    @model_validator(mode="after")
    def validate_pin(self) -> Self:
        if (self.lat is None) != (self.lng is None):
            raise ValueError("A place pin needs both latitude and longitude.")
        if self.lat is not None and not (-90 <= self.lat <= 90 and -180 <= self.lng <= 180):
            raise ValueError("Place pin coordinates are out of range.")
        return self


Revision = Annotated[int, Field(strict=True, ge=0, le=9223372036854775807)]


class RevisionCheck(RequestModel):
    expected_revision: Revision = Field(alias="expectedRevision")


class MemberEdit(MemberFields, RevisionCheck):
    pass


class SectionsEdit(RevisionCheck):
    sections: list[Section] = Field(min_length=2, max_length=len(BUILTIN_SECTION_IDS) + MAX_CUSTOM_SECTIONS)

    @model_validator(mode="after")
    def validate_sections(self) -> Self:
        if len({item.id for item in self.sections}) != len(self.sections):
            raise ValueError("Section IDs must be distinct.")
        if not any(item.visible for item in self.sections):
            raise ValueError("At least one section must stay visible.")
        return self


class ItineraryColumnsEdit(RevisionCheck):
    columns: list[ItineraryColumn] = Field(max_length=12)
    confirm_removed_ids: list[UUID] = Field(default_factory=list, max_length=12, alias="confirmRemovedIds")

    @model_validator(mode="after")
    def validate_columns(self) -> Self:
        if len({item.id for item in self.columns}) != len(self.columns):
            raise ValueError("Column IDs must be distinct.")
        if len({item.label.casefold() for item in self.columns}) != len(self.columns):
            raise ValueError("Column names must be distinct.")
        return self


class ItineraryPreferences(RevisionCheck):
    title: TripTitle
    itinerary_mode: ItineraryMode = Field(alias="itineraryMode")
    time_zone: Annotated[str, StringConstraints(min_length=1, max_length=64, pattern=r"^[^\x00]*$")] | None = Field(
        default=None, alias="timeZone",
    )

    @model_validator(mode="after")
    def validate_time_zone(self) -> Self:
        if self.time_zone is None:
            return self
        try:
            ZoneInfo(self.time_zone)
        except ZoneInfoNotFoundError as error:
            raise ValueError("Unknown time zone.") from error
        return self


class DayEdit(RevisionCheck):
    date: IsoDate | None


class ScheduledDay(RequestModel):
    id: UUID
    date: IsoDate | None


class DaysEdit(RevisionCheck):
    days: list[ScheduledDay] = Field(max_length=366)
    removed_day_ids: list[UUID] = Field(default_factory=list, max_length=366, alias="removedDayIds")
    confirm: bool = False

    @model_validator(mode="after")
    def validate_days(self) -> Self:
        identities = [day.id for day in self.days] + self.removed_day_ids
        dates = [day.date for day in self.days if day.date is not None]
        if len(set(identities)) != len(identities) or len(set(dates)) != len(dates):
            raise ValueError("Each day and date may appear only once.")
        if self.removed_day_ids and not self.confirm:
            raise ValueError("Removing days needs confirmation.")
        return self


class ConfirmDelete(RevisionCheck):
    confirm: Literal[True]


class ActivityEdit(ActivityDraft):
    expected_revision: Revision = Field(alias="expectedRevision")
    day_id: UUID | None = Field(default=None, alias="dayId")


class FirstActivity(ActivityDraft):
    expected_revision: Revision = Field(alias="expectedRevision")


class Activity(ActivityDraft):
    id: UUID


class TripSummary(BaseModel):
    id: UUID
    title: str
    start_date: date | None = Field(serialization_alias="startDate")
    end_date: date | None = Field(serialization_alias="endDate")
    time_zone: str | None = Field(default=None, serialization_alias="timeZone")


class ListedTrip(TripSummary):
    access: Literal["owner", "editor"]


class Day(BaseModel):
    id: UUID
    date: date | None
    activities: list[Activity]


class Trip(TripSummary):
    itinerary_mode: ItineraryMode = Field(serialization_alias="itineraryMode")
    revision: Revision
    days: list[Day]
    columns: list[ItineraryColumn]
    members: list[Member] = Field(default_factory=list)
    sections: list[Section] = Field(default_factory=default_sections)
    section_data: SectionData = Field(default_factory=SectionData, serialization_alias="sectionData")
    finance: Finance = Field(default_factory=Finance)
    polls: list[Poll] = Field(default_factory=list)


TripAccess = Literal["owner", "editor", "viewer"]
ImportMode = Literal["append", "replace"]


class AccessibleTrip(Trip):
    access: TripAccess


class ImportDay(RequestModel):
    date: IsoDate
    activities: list[ActivityDraft] = Field(min_length=1, max_length=1000)
    expected_activity_ids: list[UUID] | None = Field(default=None, alias="expectedActivityIds")


class ItineraryImport(RequestModel):
    mode: ImportMode
    expected_revision: Revision | None = Field(default=None, alias="expectedRevision")
    days: list[ImportDay] = Field(min_length=1, max_length=366)

    @model_validator(mode="after")
    def validate_days(self) -> Self:
        if self.mode == "replace" and self.expected_revision is None:
            raise ValueError("Replace requires expectedRevision.")
        if self.mode == "append" and "expected_revision" in self.model_fields_set:
            raise ValueError("Omit expectedRevision in Append mode.")
        if len({day.date for day in self.days}) != len(self.days):
            raise ValueError("Import dates must be unique.")
        if sum(len(day.activities) for day in self.days) > 1000:
            raise ValueError("An import may include up to 1000 activities.")
        for day in self.days:
            expected = day.expected_activity_ids
            if self.mode == "append" and "expected_activity_ids" in day.model_fields_set:
                raise ValueError("Omit expectedActivityIds in Append mode.")
            if self.mode == "replace":
                if expected is None:
                    raise ValueError("Replace requires expectedActivityIds for every imported date.")
                if len(set(expected)) != len(expected):
                    raise ValueError("expectedActivityIds cannot contain duplicates.")
        return self
