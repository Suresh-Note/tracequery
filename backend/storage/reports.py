"""Immutable analytics snapshots in each account's workspace."""
import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException


@contextmanager
def connection(folder):
    db = sqlite3.connect(folder / "reports.sqlite3")
    db.row_factory = sqlite3.Row
    try:
        with db:
            db.execute("""CREATE TABLE IF NOT EXISTS reports (
                id TEXT PRIMARY KEY, created_at TEXT NOT NULL, table_name TEXT NOT NULL,
                title TEXT NOT NULL, payload TEXT NOT NULL)""")
            yield db
    finally:
        db.close()


def save(folder, name, question, answer):
    report_id = uuid4().hex
    timestamp = datetime.now(timezone.utc).isoformat(timespec="microseconds")
    with connection(folder) as db:
        db.execute("INSERT INTO reports VALUES (?, ?, ?, ?, ?)",
                   (report_id, timestamp, name, question, json.dumps(answer, allow_nan=False)))
    return report_id


def summaries(folder):
    with connection(folder) as db:
        return [dict(row) for row in db.execute(
            "SELECT id, created_at, table_name, title FROM reports ORDER BY created_at DESC, id DESC")]


def get(folder, report_id):
    with connection(folder) as db:
        row = db.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "Report not found.")
    return {**dict(row), "type": "analytics", "payload": json.loads(row["payload"])}


def remove(folder, report_id):
    with connection(folder) as db:
        if not db.execute("DELETE FROM reports WHERE id = ?", (report_id,)).rowcount:
            raise HTTPException(404, "Report not found.")
