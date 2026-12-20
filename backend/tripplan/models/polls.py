"""Public poll models never contain login IDs or email addresses."""
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from .common import RequestModel, RevisionCheck

PollCategory = Literal["activity", "hotel", "transit", "rentalVehicles"]
PollRole = Literal["owner", "editor"]
PollText = Annotated[str, StringConstraints(min_length=1, max_length=120, pattern=r"^[^\x00]*$")]


class PollOption(RequestModel):
    id: UUID
    name: PollText


class PollEdit(RevisionCheck):
    title: PollText
    category: PollCategory
    options: list[PollOption] = Field(min_length=2, max_length=100)

    @model_validator(mode="after")
    def validate_options(self) -> Self:
        if len({option.id for option in self.options}) != len(self.options):
            raise ValueError("Poll option IDs must be distinct.")
        if len({option.name.casefold() for option in self.options}) != len(self.options):
            raise ValueError("Poll option names must be distinct.")
        return self


class BallotCast(RevisionCheck):
    option_id: UUID = Field(alias="optionId")


class PollDelete(RevisionCheck):
    confirm: Literal[True]

    @field_validator("confirm", mode="before")
    @classmethod
    def explicit_confirmation(cls, value: object) -> object:
        if value is not True:
            raise ValueError("Confirm this action explicitly.")
        return value


class PollMember(BaseModel):
    id: UUID
    name: str | None = None
    role: PollRole
    option_id: UUID | None = Field(serialization_alias="optionId")


class Poll(BaseModel):
    id: UUID
    title: str
    category: PollCategory
    options: list[PollOption]
    members: list[PollMember]
    completed: bool
    options_locked: bool = Field(serialization_alias="optionsLocked")
    my_member_id: UUID | None = Field(serialization_alias="myMemberId")
