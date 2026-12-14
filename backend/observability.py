"""Store only fixed operational fields, scoped to the account workspace."""
import logging
import sqlite3
from contextlib import closing, contextmanager
from contextvars import ContextVar
from datetime import datetime, timezone
from time import perf_counter

from fastapi import HTTPException

active = ContextVar("analytics_trace", default=None)


def provider_started(model):
    trace = active.get()
    if trace is not None:
        trace["model"] = model
        trace["stage"] = "provider"


def provider_finished(payload):
    trace = active.get()
    if trace is None:
        return
    usage = payload.get("usage") or {}
    for key in ("prompt_tokens", "completion_tokens"):
        value = usage.get(key) if isinstance(usage, dict) else None
        trace[key] = value if type(value) is int and value >= 0 else None
    for key in ("model", "system_fingerprint"):
        value = payload.get(key)
        if isinstance(value, str):
            trace[key] = value[:128]


def stage(value):
    if active.get() is not None:
        active.get()["stage"] = value


@contextmanager
def measured(folder):
    trace = dict(model=None, system_fingerprint=None, prompt_tokens=None, completion_tokens=None,
                 route="error", stage="routing", status=500)
    token = active.set(trace)
    start = perf_counter()
    try:
        yield trace
        trace["status"] = 200
    except HTTPException as exc:
        trace["status"] = exc.status_code
        raise
    finally:
        active.reset(token)
        trace["latency_ms"] = round((perf_counter() - start) * 1000, 2)
        trace["created_at"] = datetime.now(timezone.utc).isoformat()
        try:
            with closing(sqlite3.connect(folder / "analytics_metrics.sqlite3", timeout=1)) as db, db:
                db.execute("""CREATE TABLE IF NOT EXISTS requests (created_at TEXT, route TEXT,
                    stage TEXT, status INTEGER, latency_ms REAL, model TEXT, system_fingerprint TEXT,
                    prompt_tokens INTEGER, completion_tokens INTEGER)""")
                db.execute("""INSERT INTO requests VALUES (:created_at,:route,:stage,:status,
                    :latency_ms,:model,:system_fingerprint,:prompt_tokens,:completion_tokens)""", trace)
        except sqlite3.Error:
            logging.getLogger(__name__).warning("Analytics metrics write failed")
