"""Upload and response contracts for private workbook attachments."""
from dataclasses import dataclass
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from .common import RequestModel

# Base64 request bodies must fit a serverless platform's 4.5 MB limit.
MAX_UPLOAD_IMAGE_BYTES = 3_000_000
MAX_IMPORT_IMAGE_BYTES = 3_000_000
# A stored image, including a GIF or WebP normalized to PNG.
MAX_IMAGE_BYTES = 4_500_000
MAX_IMPORT_ATTACHMENTS = 100
MAX_IMAGE_BASE64_LENGTH = (MAX_UPLOAD_IMAGE_BYTES + 2) // 3 * 4
AttachmentSheet = Literal["hotels", "foodPlaces", "expenses"]
StoredAttachmentSheet = Literal["hotels", "foodPlaces", "expenses", "checkIns"]
ImageMime = Literal["image/png", "image/jpeg"]


class ManualPhotoInput(RequestModel):
    mime_type: Literal["image/png", "image/jpeg", "image/gif", "image/webp"] = Field(alias="mimeType")
    data_base64: Annotated[str, StringConstraints(min_length=4, max_length=MAX_IMAGE_BASE64_LENGTH)] = Field(alias="dataBase64")


@dataclass(frozen=True)
class PreparedImage:
    mime_type: ImageMime
    data: bytes


class WorkbookAttachmentInput(RequestModel):
    sheet: AttachmentSheet
    row: Annotated[int, Field(strict=True, ge=2, le=1_048_576)]
    mime_type: ImageMime = Field(alias="mimeType")
    data_base64: Annotated[str, StringConstraints(min_length=4, max_length=MAX_IMAGE_BASE64_LENGTH)] = Field(alias="dataBase64")


class AttachmentMetadata(RequestModel):
    id: UUID
    entry_id: UUID | None = Field(alias="entryId")
    expense_id: UUID | None = Field(alias="expenseId")
    sheet: StoredAttachmentSheet
    mime_type: ImageMime = Field(alias="mimeType")
    size_bytes: int = Field(alias="sizeBytes")


@dataclass(frozen=True)
class PreparedAttachment:
    sheet: AttachmentSheet
    row: int
    mime_type: ImageMime
    data: bytes


class InvalidManualPhoto(ValueError):
    """A selected image cannot be accepted."""


class AttachmentError(Exception):
    def __init__(self, sheet: AttachmentSheet, row: int, message: str, *, code: str):
        super().__init__(message)
        self.sheet, self.row, self.code = sheet, row, code
