from datetime import date
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from ..utils.calendar import IsoDate
from .navigation import Member, MemberFields, Section, default_sections

TripTitle = Annotated[str, StringConstraints(min_length=1, max_length=120, pattern=r"^[^\x00]*$")]
ActivityTitle = Annotated[str, StringConstraints(min_length=1, max_length=160, pattern=r"^[^\x00]*$")]
TimeText = Annotated[str, StringConstraints(pattern=r"^$|^([01][0-9]|2[0-3]):[0-5][0-9]$")]


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class TripDraft(RequestModel):
    title: TripTitle
    start_date: IsoDate = Field(alias="startDate")
    end_date: IsoDate = Field(alias="endDate")

    @model_validator(mode="after")
    def validate_range(self) -> Self:
        length = (self.end_date - self.start_date).days + 1
        if not 1 <= length <= 366:
            raise ValueError("A trip must span 1 to 366 calendar days.")
        return self


DayPart = Literal["morning", "afternoon", "evening"]
ColumnKind = Literal["text", "time", "select", "location"]
ColumnLabel = Annotated[str, StringConstraints(min_length=1, max_length=80, pattern=r"^[^\x00]*$")]
ColumnValue = Annotated[str, StringConstraints(max_length=200, pattern=r"^[^\x00]*$")]


class ItineraryColumn(RequestModel):
    id: UUID
    label: ColumnLabel
    kind: ColumnKind
    options: list[ColumnLabel] = Field(default_factory=list, max_length=24)

    @model_validator(mode="after")
    def validate_options(self) -> Self:
        if (self.kind == "select") != bool(self.options):
            raise ValueError("Only a selection column must have options.")
        if len({value.casefold() for value in self.options}) != len(self.options):
            raise ValueError("Options must be distinct.")
        return self


class ActivityDraft(RequestModel):
    model_config = ConfigDict(populate_by_name=True)
    day_part: DayPart | None = Field(default=None, alias="dayPart")
    custom_values: dict[UUID, ColumnValue] = Field(default_factory=dict, max_length=12, alias="customValues")
    title: ActivityTitle
    time: TimeText = ""
    location: Annotated[str, StringConstraints(max_length=200, pattern=r"^[^\x00]*$")] = ""
    notes: Annotated[str, StringConstraints(max_length=2000, pattern=r"^[^\x00]*$")] = ""


Revision = Annotated[int, Field(strict=True, ge=0, le=9223372036854775807)]


class RevisionCheck(RequestModel):
    expected_revision: Revision = Field(alias="expectedRevision")


class MemberEdit(MemberFields, RevisionCheck):
    pass


class SectionsEdit(RevisionCheck):
    sections: list[Section] = Field(min_length=2, max_length=2)

    @model_validator(mode="after")
    def validate_sections(self) -> Self:
        if {item.id for item in self.sections} != {item.id for item in default_sections()}:
            raise ValueError("Section IDs must include every available section once.")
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


ItineraryMode = Literal["grouped", "chronological"]


class ItineraryPreferences(RevisionCheck):
    title: TripTitle
    itinerary_mode: ItineraryMode = Field(alias="itineraryMode")


class DayEdit(RevisionCheck):
    date: IsoDate | None


class ConfirmDelete(RevisionCheck):
    confirm: Literal[True]


class ActivityEdit(ActivityDraft):
    expected_revision: Revision = Field(alias="expectedRevision")


class Activity(ActivityDraft):
    id: UUID


class TripSummary(BaseModel):
    id: UUID
    title: str
    start_date: date = Field(serialization_alias="startDate")
    end_date: date = Field(serialization_alias="endDate")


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
