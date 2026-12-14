"""Account-scoped request totals and bundled synthetic benchmark results."""
import json
import sqlite3
from contextlib import closing
from pathlib import Path

from fastapi import APIRouter, Depends

from backend.security.auth import workspace

router = APIRouter(prefix="/api", tags=["analytics"])
EVALS = Path(__file__).resolve().parents[1] / "evals"


@router.get("/quality")
def quality(folder=Depends(workspace)):
    activity = None
    path = folder / "analytics_metrics.sqlite3"
    if path.is_file():
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
            db.row_factory = sqlite3.Row
            if db.execute("SELECT 1 FROM sqlite_master WHERE name='requests'").fetchone():
                activity = dict(db.execute("""SELECT count(*) AS requests,
                    count(CASE WHEN route='clarify' THEN 1 END) AS clarifications,
                    count(CASE WHEN route='error' THEN 1 END) AS failures,
                    round(avg(latency_ms)) AS latency_ms, sum(prompt_tokens) AS input_tokens,
                    sum(completion_tokens) AS output_tokens FROM requests""").fetchone())
    runs = []
    for filename in ("live.json", "live-candidate.json"):
        path = EVALS / filename
        if path.is_file():
            run = json.loads(path.read_text(encoding="utf-8"))
            cases = list(run["cases"].values())
            scores = {}
            for metric in ("sql_result", "clarification", "final_answer"):
                values = [case[metric] for case in cases if case[metric] is not None]
                scores[metric] = f"{sum(values)}/{len(values)}"
            runs.append({"version": run["version"], "scores": scores,
                         "model": next((case["model"] for case in cases if case["model"]), None)})
    return {"activity": activity, "benchmarks": runs}
