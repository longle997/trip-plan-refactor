"""Add three synthetic pictures to the existing eight-sheet QA workbook."""
from io import BytesIO
from pathlib import Path
import sys

from openpyxl import load_workbook
from openpyxl.drawing.image import Image as WorkbookImage
from PIL import Image, ImageDraw


if __name__ == "__main__":
    fixtures = Path(sys.argv[1])
    workbook = load_workbook(fixtures / "four-day.xlsx")
    for sheet, anchor, mode, fmt, text, fill in (
        ("Khách sạn", "D2", "RGB", "PNG", "DEMO LODGE", "#d7ecdc"),
        ("Ăn uống", "G2", "RGB", "JPEG", "DEMO CAFE", "#f5e6ce"),
        ("Chi phí", "F2", "RGB", "PNG", "DEMO RECEIPT", "#dbe9f6"),
    ):
        raster = Image.new(mode, (320, 96), fill)
        draw = ImageDraw.Draw(raster)
        draw.rectangle((10, 10, 310, 86), outline="#295843", width=3)
        draw.text((24, 40), text, fill="#123423")
        data = BytesIO()
        raster.save(data, format=fmt)
        data.seek(0)
        workbook[sheet].add_image(WorkbookImage(data), anchor)
    workbook.save(fixtures / "four-day-with-pictures.xlsx")
