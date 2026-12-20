"""Normalized worksheets; physical row numbers are retained for errors."""
from typing import Annotated, Generic, Self, TypeVar

from pydantic import Field, StringConstraints, model_validator

from ..utils.calendar import IsoDate
from .attachments import MAX_IMPORT_ATTACHMENTS, WorkbookAttachmentInput
from .columns import ColumnValue
from .common import RequestModel, RevisionCheck
from .finance import ExpenseTime, PositiveVnd
from .itinerary import ActivityTitle, DayPart, ImportMode, TimeText
from .navigation import MemberFields

T = TypeVar("T")
WORKBOOK_KEYS = ("activities", "people", "expenses", "hotels", "transit", "rentalVehicles", "checkIns", "foodPlaces")


class WorkbookRow(RequestModel, Generic[T]):
    row: Annotated[int, Field(strict=True, ge=2, le=1_048_576)]
    data: T


class WorkbookActivity(RequestModel):
    day: Annotated[int, Field(strict=True, ge=1, le=366)]
    date: IsoDate | None = None
    day_part: DayPart | None = Field(default=None, alias="dayPart")
    title: ActivityTitle
    time: TimeText = ""
    location: Annotated[str, StringConstraints(max_length=160, pattern=r"^[^\x00]*$")] = ""
    notes: Annotated[str, StringConstraints(max_length=2000, pattern=r"^[^\x00]*$")] = ""


class WorkbookExpense(RequestModel):
    title: Annotated[str, StringConstraints(min_length=1, max_length=120, pattern=r"^[^\x00]*$")]
    amount: PositiveVnd
    payer_name: Annotated[str, StringConstraints(min_length=1, max_length=120, pattern=r"^[^\x00]*$")] = Field(alias="payerName")
    date: IsoDate | None = None
    time: ExpenseTime = ""
    notes: Annotated[str, StringConstraints(max_length=500, pattern=r"^[^\x00]*$")] = ""


EntryValues = Annotated[dict[str, ColumnValue], Field(max_length=8)]


class WorkbookSheets(RequestModel):
    activities: list[WorkbookRow[WorkbookActivity]] = Field(default_factory=list, max_length=1000)
    people: list[WorkbookRow[MemberFields]] = Field(default_factory=list, max_length=1000)
    expenses: list[WorkbookRow[WorkbookExpense]] = Field(default_factory=list, max_length=1000)
    hotels: list[WorkbookRow[EntryValues]] = Field(default_factory=list, max_length=1000)
    transit: list[WorkbookRow[EntryValues]] = Field(default_factory=list, max_length=1000)
    rental_vehicles: list[WorkbookRow[EntryValues]] = Field(default_factory=list, max_length=1000, alias="rentalVehicles")
    check_ins: list[WorkbookRow[EntryValues]] = Field(default_factory=list, max_length=1000, alias="checkIns")
    food_places: list[WorkbookRow[EntryValues]] = Field(default_factory=list, max_length=1000, alias="foodPlaces")

    @model_validator(mode="after")
    def validate_worksheets(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("Import at least one known worksheet.")
        for key in self.model_fields_set:
            rows = getattr(self, key)
            if len({item.row for item in rows}) != len(rows):
                raise ValueError("Physical rows cannot occur twice in a worksheet.")
        return self


class WorkbookImport(RevisionCheck):
    mode: ImportMode
    sheets: WorkbookSheets
    attachments: list[WorkbookAttachmentInput] = Field(default_factory=list, max_length=MAX_IMPORT_ATTACHMENTS)

    @model_validator(mode="after")
    def validate_append(self) -> Self:
        if self.mode == "append" and not any(getattr(self.sheets, key) for key in self.sheets.model_fields_set):
            raise ValueError("Append needs at least one data row.")
        return self
