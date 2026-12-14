from fastapi import APIRouter, Depends
from fastapi.responses import HTMLResponse

from backend.security.auth import workspace
from backend.services.report_export import render_html
from backend.storage import reports

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("")
def history(type: str | None = None, folder=Depends(workspace)):
    return {"reports": reports.summaries(folder) if type in (None, "analytics") else []}


@router.get("/{report_id}")
def detail(report_id: str, folder=Depends(workspace)):
    return reports.get(folder, report_id)


@router.get("/{report_id}/download")
def download(report_id: str, folder=Depends(workspace)):
    report = reports.get(folder, report_id)
    return HTMLResponse(render_html(report), headers={
        "Content-Disposition": f'attachment; filename="tracequery-{report["id"]}.html"',
        "Cache-Control": "private, no-store"})


@router.delete("/{report_id}", status_code=204)
def delete(report_id: str, folder=Depends(workspace)):
    reports.remove(folder, report_id)
