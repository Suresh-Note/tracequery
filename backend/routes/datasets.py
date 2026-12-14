"""Authenticated dataset ingestion and management."""
import csv
import json
from io import StringIO

from fastapi import Depends, APIRouter, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import StreamingResponse

from backend.security.auth import current_account, workspace
from backend.services.cleaning import RENTAL_RULE, RENTAL_TERM, audit, clean_rows, completeness, prepare
from backend.services.ingestion import read_upload
from backend.storage import datasets as store

router = APIRouter(prefix="/api", tags=["Datasets"], dependencies=[Depends(current_account)])


@router.post("/check-data")
def check(file: UploadFile = File(...)):
    name, headers, raw = read_upload(file)
    columns, kinds, rows = prepare(headers, raw)
    return {"filename": file.filename, "target_table": name, **audit(headers, columns, kinds, rows)}


@router.post("/clean")
def clean(file: UploadFile = File(...), remove_duplicates: bool = False,
          replacements: str = Form("{}"), allow_active_blank: bool = Form(False), folder=Depends(workspace)):
    try:
        policy = json.loads(replacements)
    except ValueError as exc:
        raise HTTPException(422, "Invalid replacements.") from exc
    name, headers, raw = read_upload(file)
    columns, kinds, rows = prepare(headers, raw)
    note = None
    if allow_active_blank:
        if not {"end_date", "status"}.issubset(columns) or not isinstance(policy, dict):
            raise HTTPException(422, "The active rental rule requires status and end_date.")
        if any(header in policy for header, column in zip(headers, columns) if column in {"status", "end_date"}):
            raise HTTPException(422, "Keep status and end_date empty when approving the active rental rule.")
        note = ("metric", RENTAL_TERM, RENTAL_RULE if "start_date" in columns else
                "An active rental may have a NULL end_date. A closed rental with no end date needs review.")
    kept, filled = clean_rows(headers, columns, kinds, rows, policy, remove_duplicates)
    missing = sum(row.count(None) for row in kept)
    expected = 0
    if allow_active_blank:
        end, status = columns.index("end_date"), columns.index("status")
        expected = sum(row[end] is None and str(row[status]).casefold() == "active" for row in kept)
    store.publish(folder, name, columns, kinds, kept, note=note)
    return {"table_name": name, "cleaned_filename": f"cleaned_{name}.csv", "raw_rows": len(raw),
            "cleaned_rows": len(kept), "duplicates_removed": len(raw)-len(kept),
            "filled_by_column": filled, "missing_remaining": missing,
            "expected_blanks": expected, "needs_review": missing - expected,
            "quality_score": completeness(missing, len(kept)*len(columns)),
            "column_types": dict(zip(columns,kinds))}


@router.get("/datasets")
def list_datasets(folder=Depends(workspace)):
    return {"tables": store.datasets(folder)}


@router.get("/datasets/{name}/preview")
def dataset_page(name: str, offset: int = Query(0, ge=0), folder=Depends(workspace)):
    return store.preview(folder, name, offset)


@router.delete("/datasets/{name}")
def remove(name: str, folder=Depends(workspace)):
    store.delete(folder, name)
    return {"table_name": name}


def from_filename(filename):
    if not filename.startswith("cleaned_") or not filename.endswith(".csv"):
        raise HTTPException(404, "Cleaned CSV not found.")
    return filename[8:-4]


@router.get("/cleaned-preview/{filename}")
def cleaned_page(filename: str, offset: int = Query(0, ge=0), folder=Depends(workspace)):
    return store.preview(folder, from_filename(filename), offset)


@router.get("/download/{filename}")
def download(filename: str, folder=Depends(workspace)):
    name = from_filename(filename)
    # Open the read snapshot before sending the HTTP response.
    with store.connection(folder) as db:
        db.execute("BEGIN")
        store.require(db, name)
        cursor = db.execute(f"SELECT * FROM {store.table(name)}")
        import tempfile
        output = tempfile.SpooledTemporaryFile(mode="w+", newline="", encoding="utf-8", max_size=1024*1024)
        try:
            writer = csv.writer(output)
            writer.writerow([c[0] for c in cursor.description])
            writer.writerows(cursor)
            output.seek(0)
        except BaseException:
            output.close()
            raise

    def chunks():
        with output:
            while chunk := output.read(65536):
                yield chunk
    from urllib.parse import quote
    return StreamingResponse(chunks(), media_type="text/csv",
                             headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}"})
