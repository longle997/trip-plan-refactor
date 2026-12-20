from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

SectionId = Literal["itinerary", "members"]


class MemberFields(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: Annotated[str, StringConstraints(min_length=1, max_length=120, pattern=r"^[^\x00]*$")]
    phone: Annotated[str, StringConstraints(max_length=40, pattern=r"^[^\x00]*$")] = ""


class Member(MemberFields):
    id: UUID


class Section(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: SectionId
    visible: Annotated[bool, Field(strict=True)]


def default_sections() -> list[Section]:
    return [Section(id="itinerary", visible=True), Section(id="members", visible=True)]
