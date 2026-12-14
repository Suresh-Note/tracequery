"""Read one bounded CSV or XLSX worksheet without guessing identifier types."""
import codecs
import csv
import re
from datetime import date, datetime
from io import BytesIO, StringIO
from pathlib import Path
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile, ZipFile

from fastapi import HTTPException, UploadFile
from openpyxl import load_workbook

MAX_BYTES = 25 * 1024 * 1024
MAX_ROWS = 250_000
MAX_COLUMNS = 250


def dataset_name(filename):
    name = re.sub(r"[^\w]+", "_", Path(filename).stem.casefold()).strip("_")
    if not name or len(name) > 100:
        raise HTTPException(422, "Choose a shorter, nonempty dataset name.")
    return name


def excel_value(cell):
    value = cell.value
    if cell.data_type in ("f", "e"):
        raise HTTPException(422, f"Cell {cell.coordinate} contains a formula or error. Export calculated values first.")
    if isinstance(value, int) and value >= 0 and re.fullmatch("0+", cell.number_format or ""):
        return str(value).zfill(len(cell.number_format))
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return None if value is None else str(value)


def read_sheet(content):
    with ZipFile(BytesIO(content)) as archive:
        if sum(item.file_size for item in archive.infolist()) > 100 * 1024 * 1024:
            raise HTTPException(413, "Expanded workbook exceeds 100 MiB.")
    book = load_workbook(BytesIO(content), read_only=True, data_only=False)
    try:
        sheet = book.worksheets[0]
        sheet.reset_dimensions()
        for cells in sheet.iter_rows():
            yield [excel_value(cell) for cell in cells]
    finally:
        book.close()


def read_upload(file: UploadFile):
    filename = file.filename or ""
    target = dataset_name(filename)
    extension = Path(filename).suffix.lower()
    if extension not in {".csv", ".xlsx"}:
        raise HTTPException(415, "Choose a CSV or XLSX file.")
    content = file.file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "File exceeds 25 MiB.")
    try:
        if extension == ".csv":
            encoding = "utf-16" if content.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)) else "utf-8-sig"
            decoded = content.decode(encoding)
            if "\x00" in decoded:
                raise ValueError("Unexpected binary data")
            stream = csv.reader(StringIO(decoded, newline=""), strict=True)
        else:
            stream = read_sheet(content)
        headers = None
        rows = []
        for record in stream:
            if not record or all(value is None for value in record):
                continue
            if len(record) > MAX_COLUMNS:
                raise HTTPException(413, "Dataset exceeds 250 columns.")
            if headers is None:
                headers = [str(v).strip() if v is not None else "" for v in record]
                if not all(headers) or len({h.casefold() for h in headers}) != len(headers):
                    raise HTTPException(422, "Provide a unique, nonempty header for every column.")
                continue
            if extension == ".xlsx" and len(record) < len(headers):
                record += [None] * (len(headers) - len(record))
            if len(record) != len(headers):
                raise HTTPException(422, f"Data record {len(rows)+1} has the wrong number of fields.")
            if len(rows) >= MAX_ROWS:
                raise HTTPException(413, "Dataset exceeds 250,000 rows.")
            rows.append(record)
        if headers is None:
            raise HTTPException(422, "The file needs a header row.")
        return target, headers, rows
    except (ValueError, csv.Error, BadZipFile, ParseError, KeyError, IndexError, OSError) as exc:
        raise HTTPException(422, "Unreadable file. Use UTF-8/UTF-16 CSV or a valid XLSX workbook.") from exc
