import base64
from io import BytesIO
from unittest import TestCase
from unittest.mock import patch

from PIL import Image
from pydantic import ValidationError
from tripplan.models.attachments import (
    MAX_IMPORT_IMAGE_BYTES, MAX_UPLOAD_IMAGE_BYTES, AttachmentError, InvalidManualPhoto, ManualPhotoInput,
    WorkbookAttachmentInput,
)
from tripplan.services.attachments import prepare_manual_photo, prepare_workbook_attachments
from tripplan.utils.raster_image import ImageTooLarge, decode_raster


def pixel():
    buffer = BytesIO()
    Image.new("RGB", (2, 2), "green").save(buffer, format="PNG")
    return buffer.getvalue()


class AttachmentValidationTests(TestCase):
    def test_valid_png_retains_original_bytes_and_enforces_pixel_and_byte_caps(self):
        raw = pixel()
        encoded = base64.b64encode(raw).decode("ascii")
        self.assertEqual(decode_raster(encoded, "image/png", max_bytes=len(raw), max_pixels=4), raw)
        with self.assertRaises(ImageTooLarge):
            decode_raster(encoded, "image/png", max_bytes=len(raw) - 1, max_pixels=4)
        with self.assertRaises(ImageTooLarge):
            decode_raster(encoded, "image/png", max_bytes=len(raw), max_pixels=3)

    def test_truncated_and_malformed_data_are_not_images(self):
        for encoded in ("!???", base64.b64encode(pixel()[:32]).decode("ascii")):
            with self.subTest(encoded=encoded), self.assertRaises(ValueError):
                decode_raster(encoded, "image/png", max_bytes=1_000, max_pixels=4)

    def test_manual_receipt_normalizes_gif_and_webp_to_a_still_png(self):
        for mime, filetype in (("image/gif", "GIF"), ("image/webp", "WEBP")):
            with self.subTest(filetype=filetype), BytesIO() as buffer:
                with Image.new("RGB", (5, 7), "green") as image:
                    image.save(buffer, format=filetype)
                receipt = prepare_manual_photo(ManualPhotoInput(
                    mimeType=mime, dataBase64=base64.b64encode(buffer.getvalue()).decode("ascii"),
                ))
                self.assertEqual(receipt.mime_type, "image/png")
                with Image.open(BytesIO(receipt.data)) as rendered:
                    self.assertEqual((rendered.format, rendered.size, rendered.n_frames), ("PNG", (5, 7), 1))

    def test_aggregate_cap_and_count_apply_before_write(self):
        data = pixel()
        encoded = base64.b64encode(data).decode("ascii")
        a, b = [
            WorkbookAttachmentInput(sheet="hotels", row=row, mimeType="image/png", dataBase64=encoded)
            for row in (2, 3)
        ]
        for cap, value in (("MAX_IMPORT_IMAGE_BYTES", len(data) * 2 - 1), ("MAX_IMPORT_ATTACHMENTS", 1)):
            with self.subTest(cap=cap), patch(f"tripplan.services.attachments.{cap}", value):
                with self.assertRaises(AttachmentError) as error:
                    prepare_workbook_attachments([a, b])
                self.assertEqual((error.exception.code, error.exception.row), ("attachment_limit", 3))

    def test_an_upload_fits_a_serverless_request_even_when_stored_output_may_be_larger(self):
        data = pixel()
        encoded = base64.b64encode(data).decode("ascii")
        photo = ManualPhotoInput(mimeType="image/png", dataBase64=encoded)
        item = WorkbookAttachmentInput(sheet="hotels", row=2, mimeType="image/png", dataBase64=encoded)
        with patch("tripplan.services.attachments.MAX_UPLOAD_IMAGE_BYTES", len(data) - 1):
            with self.assertRaises(InvalidManualPhoto):
                prepare_manual_photo(photo)
            with self.assertRaises(AttachmentError):
                prepare_workbook_attachments([item])
        longest = (MAX_UPLOAD_IMAGE_BYTES + 2) // 3 * 4
        with self.assertRaises(ValidationError):
            ManualPhotoInput(mimeType="image/png", dataBase64="A" * (longest + 4))
        self.assertLess(longest, 4_500_000)
        self.assertLess((MAX_IMPORT_IMAGE_BYTES + 2) // 3 * 4, 4_500_000)
