from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

BUILTIN_SECTION_IDS = ("itinerary", "members", "expenses", "lodging", "transport", "favorites", "polls")
MAX_CUSTOM_SECTIONS = 24


def section_identity(value: str) -> str:
    if value in BUILTIN_SECTION_IDS:
        return value
    try:
        return str(UUID(value))
    except ValueError:
        raise ValueError("An unknown section ID cannot appear in the workspace.") from None


SectionId = Annotated[str, AfterValidator(section_identity)]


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
    return [Section(id=identity, visible=True) for identity in BUILTIN_SECTION_IDS]
