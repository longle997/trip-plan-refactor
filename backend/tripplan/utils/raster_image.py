"""Validate bounded base64-encoded PNG/JPEG files without rewriting pixels."""
import base64
from binascii import Error as Base64Error
from io import BytesIO

from PIL import Image

_ALLOWED_FORMATS = {"image/png": "PNG", "image/jpeg": "JPEG"}


class ImageTooLarge(ValueError):
    """The decoded bytes or image dimensions exceed the supplied limits."""


def decode_raster(value: str, mime_type: str, *, max_bytes: int, max_pixels: int) -> bytes:
    try:
        data = base64.b64decode(value, validate=True)
    except (ValueError, Base64Error):
        raise ValueError("Invalid base64 image data.") from None
    if not data:
        raise ValueError("Empty image.")
    if len(data) > max_bytes:
        raise ImageTooLarge("Image data is too large.")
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
