import json
import sqlite3
from contextlib import closing

import pytest
from fastapi import HTTPException

from backend import observability
from backend.evals.run_evals import run, score


def test_replay_and_independent_scoring(tmp_path):
    report = run("replay", "test", tmp_path)
    assert len(report["cases"]) == 12
    assert all(value is not False for case in report["cases"].values()
               for value in (case["sql_result"], case["clarification"], case["final_answer"]))
    case = {"id": "sales-total", "expected_rows": [[520]]}
    answer = {"action": "answer", "result": {"rows": [(520,)]},
              "presentation": {"headline": "sales: 520.5"}}
    scores = score(case, answer)
    assert scores["sql_result"] and not scores["final_answer"]
    assert score(case, {"action": "clarify", "question": "Which metric?"})["clarification"] is False


def test_failure_telemetry_excludes_content(tmp_path):
    with pytest.raises(HTTPException):
        with observability.measured(tmp_path):
            observability.provider_started("model-id")
            observability.provider_finished({"model": "reported-model", "system_fingerprint": "fp",
                "usage": {"prompt_tokens": 20, "completion_tokens": 10},
                "choices": ["confidential text"]})
            raise HTTPException(502, "confidential text")
    with closing(sqlite3.connect(tmp_path / "analytics_metrics.sqlite3")) as db:
        db.row_factory = sqlite3.Row
        event = dict(db.execute("SELECT * FROM requests").fetchone())
    assert event["model"] == "reported-model" and event["system_fingerprint"] == "fp"
    assert event["status"] == 502 and event["route"] == "error"
    assert (event["prompt_tokens"], event["completion_tokens"]) == (20, 10)
    assert "confidential text" not in json.dumps(event)
