"""Validate workbook images and enforce per-request limits before insertion."""
from collections.abc import Sequence
from uuid import UUID

from ..models.attachments import (
    MAX_IMAGE_BYTES, MAX_IMPORT_ATTACHMENTS, MAX_IMPORT_IMAGE_BYTES, MAX_UPLOAD_IMAGE_BYTES, AttachmentError,
    AttachmentMetadata, InvalidManualPhoto, ManualPhotoInput, PreparedAttachment, PreparedImage, WorkbookAttachmentInput,
)
from ..repositories.attachments import AttachmentRepository
from ..utils.raster_image import ImageTooLarge, decode_raster, first_frame_as_png
from ..utils.tokens import token_digest

MAX_IMAGE_PIXELS = 16_000_000


def prepare_workbook_attachments(items: Sequence[WorkbookAttachmentInput]) -> list[PreparedAttachment]:
    receipts: set[int] = set()
    total = 0
    prepared = []
    for index, item in enumerate(items):
        if index >= MAX_IMPORT_ATTACHMENTS:
            raise AttachmentError(item.sheet, item.row, "Too many workbook images.", code="attachment_limit")
        if item.sheet == "expenses":
            if item.row in receipts:
                raise AttachmentError(item.sheet, item.row, "Only one receipt can be imported per expense.", code="attachment_duplicate_receipt")
            receipts.add(item.row)
        try:
            data = decode_raster(item.data_base64, item.mime_type,
                                 max_bytes=min(MAX_UPLOAD_IMAGE_BYTES, MAX_IMPORT_IMAGE_BYTES - total),
                                 max_pixels=MAX_IMAGE_PIXELS)
        except ImageTooLarge:
            raise AttachmentError(item.sheet, item.row, "Workbook image size limit exceeded.", code="attachment_limit") from None
        except ValueError:
            raise AttachmentError(item.sheet, item.row, "The attachment must be a valid PNG or JPEG image.", code="attachment_invalid") from None
        total += len(data)
        prepared.append(PreparedAttachment(item.sheet, item.row, item.mime_type, data))
    return prepared


def prepare_manual_photo(item: ManualPhotoInput) -> PreparedImage:
    try:
        if item.mime_type in ("image/png", "image/jpeg"):
            data = decode_raster(item.data_base64, item.mime_type, max_bytes=MAX_UPLOAD_IMAGE_BYTES,
                                 max_pixels=MAX_IMAGE_PIXELS)
            return PreparedImage(item.mime_type, data)
        return PreparedImage("image/png", first_frame_as_png(item.data_base64, item.mime_type,
                             max_bytes=MAX_UPLOAD_IMAGE_BYTES,
                             max_output_bytes=MAX_IMAGE_BYTES, max_pixels=MAX_IMAGE_PIXELS))
    except ImageTooLarge:
        raise InvalidManualPhoto("The photo exceeds the image size limit.") from None
    except ValueError:
        raise InvalidManualPhoto("The photo could not be read.") from None


class AttachmentService:
    def __init__(self, repository: AttachmentRepository):
        self.repository = repository

    def list_attachments(self, trip_id: UUID, actor: UUID | None, view_key: str | None) -> list[AttachmentMetadata]:
        return self.repository.listing(trip_id, actor, token_digest(view_key))

    def read_attachment(self, trip_id: UUID, attachment_id: UUID, actor: UUID | None, view_key: str | None) -> tuple[str, bytes]:
        return self.repository.read(trip_id, attachment_id, actor, token_digest(view_key))
