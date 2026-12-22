"""Validate bounded base64-encoded PNG/JPEG files without rewriting pixels."""
import base64
from binascii import Error as Base64Error
from io import BytesIO

from PIL import Image

_ALLOWED_FORMATS = {"image/png": "PNG", "image/jpeg": "JPEG"}


class ImageTooLarge(ValueError):
    """The decoded bytes or image dimensions exceed the supplied limits."""


def _bounded_image_bytes(value: str, max_bytes: int) -> bytes:
    try:
        data = base64.b64decode(value, validate=True)
    except (ValueError, Base64Error):
        raise ValueError("Invalid base64 image data.") from None
    if not data:
        raise ValueError("Empty image.")
    if len(data) > max_bytes:
        raise ImageTooLarge("Image data is too large.")
    return data


def decode_raster(value: str, mime_type: str, *, max_bytes: int, max_pixels: int) -> bytes:
    data = _bounded_image_bytes(value, max_bytes)
    try:
        with Image.open(BytesIO(data), formats=tuple(_ALLOWED_FORMATS.values())) as image:
            if image.format != _ALLOWED_FORMATS.get(mime_type) or getattr(image, "n_frames", 1) != 1:
                raise ValueError("The image format does not match the declared type.")
            if image.width * image.height > max_pixels:
                raise ImageTooLarge("Image dimensions are too large.")
            image.verify()
        # PNG's verify checks its chunks. Reopen and decode to also detect
        # truncated raster data (JPEG verify alone does not decode pixels).
        with Image.open(BytesIO(data), formats=tuple(_ALLOWED_FORMATS.values())) as image:
            image.load()
    except Image.DecompressionBombError:
        raise ImageTooLarge("Image dimensions are too large.") from None
    except (OSError, SyntaxError, EOFError):
        raise ValueError("Invalid or truncated image data.") from None
    return data


def first_frame_as_png(value: str, mime_type: str, *, max_bytes: int, max_output_bytes: int, max_pixels: int) -> bytes:
    """Normalize a manual GIF or WebP photo to a bounded still PNG."""
    formats = {"image/gif": "GIF", "image/webp": "WEBP"}
    if mime_type not in formats:
        raise ValueError("Unsupported image type.")
    data = _bounded_image_bytes(value, max_bytes)
    rendered = BytesIO()
    try:
        with Image.open(BytesIO(data), formats=[formats[mime_type]]) as source:
            if source.width * source.height > max_pixels:
                raise ImageTooLarge("Image dimensions are too large.")
            source.load()
            with source.convert("RGBA") as pixels:
                pixels.info.clear()
                pixels.save(rendered, format="PNG")
    except Image.DecompressionBombError:
        raise ImageTooLarge("Image dimensions are too large.") from None
    except (OSError, SyntaxError, EOFError):
        raise ValueError("Invalid or truncated image data.") from None
    if rendered.tell() > max_output_bytes:
        raise ImageTooLarge("The normalized image is too large.")
    return rendered.getvalue()
