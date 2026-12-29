from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, model_validator

from .columns import ColumnValue, ItineraryColumn
from .attachments import ManualPhotoInput
from .common import RequestModel, RevisionCheck


BuiltinColumnKind = Literal["lodging", "ride", "rental", "expense"]
EntryKind = Literal["lodging", "ride", "rental", "check-in", "food", "custom"]
EntryKey = Annotated[str, StringConstraints(min_length=1, max_length=40)]


class EntryFields(RequestModel):
    kind: EntryKind
    section_id: UUID | None = Field(alias="sectionId")
    values: dict[EntryKey, ColumnValue] = Field(max_length=20)

    @model_validator(mode="after")
    def check_section_identity(self) -> Self:
        if (self.kind == "custom") != (self.section_id is not None):
            raise ValueError("Only custom entries take a custom section ID.")
        return self


class EntryEdit(EntryFields, RevisionCheck):
    photo: ManualPhotoInput | None = None
    photos: list[ManualPhotoInput] = Field(default_factory=list, max_length=12)

    @model_validator(mode="after")
    def validate_photo(self) -> Self:
        uploads = [*self.photos]
        if self.photo is not None:
            uploads.append(self.photo)
        if uploads and self.kind not in ("lodging", "food", "check-in"):
            raise ValueError("Only lodging, food, and check-in entries can take a photo.")
        return self


class SectionEntry(BaseModel):
    id: UUID
    kind: EntryKind
    section_id: UUID | None = Field(serialization_alias="sectionId")
    values: dict[str, str]


class CustomSectionFields(RequestModel):
    title: Annotated[str, StringConstraints(min_length=1, max_length=80, pattern=r"^[^\x00]*$")]
    columns: list[ItineraryColumn] = Field(max_length=12)

    @model_validator(mode="after")
    def validate_columns(self) -> Self:
        if len({column.id for column in self.columns}) != len(self.columns):
            raise ValueError("Column IDs must be distinct.")
        if len({column.label.casefold() for column in self.columns}) != len(self.columns):
            raise ValueError("Column names must be distinct.")
        return self


class CustomSectionEdit(CustomSectionFields, RevisionCheck):
    confirm_removed_ids: list[UUID] = Field(default_factory=list, max_length=12, alias="confirmRemovedIds")

    @model_validator(mode="after")
    def validate_confirmed_ids(self) -> Self:
        if len(set(self.confirm_removed_ids)) != len(self.confirm_removed_ids):
            raise ValueError("Confirmed removal IDs must be distinct.")
        return self


class CustomSection(CustomSectionFields):
    id: UUID


class SectionData(BaseModel):
    entries: list[SectionEntry] = Field(default_factory=list)
    custom_sections: list[CustomSection] = Field(default_factory=list, serialization_alias="customSections")
    builtin_columns: dict[BuiltinColumnKind, list[ItineraryColumn]] = Field(
        default_factory=dict, serialization_alias="builtinColumns",
    )
