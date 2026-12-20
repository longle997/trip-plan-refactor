from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import Field, StringConstraints, model_validator

from .common import RequestModel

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
