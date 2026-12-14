"""Execute one bounded, read-only statement on one user-selected dataset."""
import json
import math
import sqlite3
import time
from contextlib import closing

from fastapi import HTTPException
from backend.storage.datasets import require

MAX_ROWS = 1000
MAX_BYTES = 1024 * 1024
TIMEOUT = 2.0
FUNCTIONS = frozenset("""
    abs avg coalesce count date datetime dense_rank glob ifnull instr julianday lag lead
    length like lower ltrim max min nullif rank replace round row_number rtrim strftime
    substr substring sum time total trim typeof unixepoch upper
""".split())


def execute(folder, name, sql):
    path = folder / "datasets.sqlite3"
    if not path.is_file():
        raise HTTPException(404, "Dataset not found.")
    physical_table = "dataset_" + name
    deadline = time.monotonic() + TIMEOUT

    def authorize(action, first, second, database, source):
        if action == sqlite3.SQLITE_SELECT:
            return sqlite3.SQLITE_OK
        if action == sqlite3.SQLITE_READ and first == physical_table and database in ("main", None):
            return sqlite3.SQLITE_OK
        if action == sqlite3.SQLITE_FUNCTION and (second or "").lower() in FUNCTIONS:
            return sqlite3.SQLITE_OK
        return sqlite3.SQLITE_DENY

    try:
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=TIMEOUT)) as db:
            db.execute("PRAGMA query_only=ON")
            db.execute("PRAGMA trusted_schema=OFF")
            db.execute("BEGIN")
            require(db, name)
            db.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, MAX_BYTES)
            db.setlimit(sqlite3.SQLITE_LIMIT_COLUMN, 250)
            db.setlimit(sqlite3.SQLITE_LIMIT_COMPOUND_SELECT, 12)
            db.set_authorizer(authorize)
            db.set_progress_handler(lambda: time.monotonic() >= deadline, 100)
            cursor = db.execute(sql)
            if cursor.description is None:
                raise HTTPException(422, "Expected a SELECT statement.")
            columns = [field[0] for field in cursor.description]
            rows = []
            # Budget the JSON payload, including escaping, separators and metadata.
            size = len(json.dumps({"columns": columns, "rows": [], "row_count": MAX_ROWS},
                                  ensure_ascii=False).encode())
            if size > MAX_BYTES:
                raise HTTPException(422, "Result size limit exceeded.")
            for row in cursor:
                if time.monotonic() >= deadline:
                    raise HTTPException(422, "Query exceeded its time limit.")
                for value in row:
                    if isinstance(value, bytes) or isinstance(value, float) and not math.isfinite(value):
                        raise HTTPException(422, "Unsupported result value.")
                size += len(json.dumps(row, ensure_ascii=False).encode()) + 1
                if len(rows) >= MAX_ROWS or size > MAX_BYTES:
                    raise HTTPException(422, "Result limit exceeded. Aggregate or filter your query.")
                rows.append(row)
            return {"columns": columns, "rows": rows, "row_count": len(rows)}
    except sqlite3.Error as exc:
        if getattr(exc, "sqlite_errorcode", None) == sqlite3.SQLITE_INTERRUPT:
            raise HTTPException(422, "Query exceeded its time limit.") from exc
        raise HTTPException(422, "Query rejected. Use a single read-only SELECT on the selected dataset.") from exc
