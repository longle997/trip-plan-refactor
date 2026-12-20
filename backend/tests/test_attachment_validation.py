import base64
from io import BytesIO
from unittest import TestCase
from unittest.mock import patch

from PIL import Image
from tripplan.models.attachments import AttachmentError, WorkbookAttachmentInput
from tripplan.services.attachments import prepare_workbook_attachments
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
