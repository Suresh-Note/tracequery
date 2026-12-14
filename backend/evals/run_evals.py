"""Run the synthetic sales benchmark or compare two saved runs."""
import argparse
import csv
import hashlib
import json
import re
import sqlite3
import tempfile
from contextlib import closing, nullcontext
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException

from backend.llm import groq_client
from backend.services.analytics_agent import ask
from backend.storage.datasets import publish

HERE = Path(__file__).resolve().parent
SALES = HERE.parent / "tests" / "fixtures" / "sales.csv"
CASES = HERE / "cases.json"
# The headline must communicate the scalar, endpoints or leader. The ordered
# breakdown is checked separately against every expected SQL row.
FACTS = {
    "order-count": ["8"], "sales-total": ["520"], "date-range": ["2025-02-28", "2025-04-05"],
    "march-total": ["290"], "march-regions": ["South", "100"], "march-leader": ["South", "100"],
    "march-average": ["58"], "lamp-sales": ["170"], "largest-order": ["001", "120"], "may-orders": ["0"],
}
AMBIGUOUS = {
    "best-region": "Which region performed best?",
    "leading-region": "Which is our leading region?",
}
METRICS = ("sql_result", "clarification", "final_answer")


def score(case, answer):
    expected = case.get("expected_rows")
    clarify = answer.get("action") == "clarify"
    answered = answer.get("action") == "answer"
    if expected is None:
        followup = answer.get("question", "").lower()
        specific = any(word in followup for word in ("metric", "measure", "sales", "revenue", "count"))
        return dict(sql_result=None, clarification=clarify and specific, final_answer=None)
    actual = [list(row) for row in answer.get("result", {}).get("rows", [])]
    headline = answer.get("presentation", {}).get("headline", "")
    def contains(fact):
        # A decimal fraction or longer identifier must not satisfy a whole fact.
        pattern = r"(?<![\w.])" + re.escape(fact)
        if fact.isdigit() and not fact.startswith("00"):
            pattern += r"(?:\.0+)?"
        return re.search(pattern + r"(?!\w|\.\d)", headline, re.I) is not None
    return dict(sql_result=answered and actual == expected, clarification=answered,
                final_answer=answered and all(contains(f) for f in FACTS[case["id"]]))


def run(mode, version, folder):
    cases = json.loads(CASES.read_text())
    cases.extend({"id": key, "question": text} for key, text in AMBIGUOUS.items())
    with SALES.open(newline="") as stream:
        columns, *rows = csv.reader(stream)
    publish(folder, "sales", columns, ["text", "date", "text", "text", "integer"], rows)
    results = {}
    for case in cases:
        # The replay oracle exercises real routing, SQL execution and presentation.
        # A missed local ambiguity deliberately reaches a query in replay mode.
        sql = case.get("reference_sql", "SELECT COUNT(*) FROM sales").replace("FROM sales", "FROM dataset_sales")
        provider = (patch.object(groq_client, "plan", return_value={"action": "query", "sql": sql})
                    if mode == "replay" else nullcontext())
        with provider:
            try:
                answer = ask(folder, "sales", case["question"], True)
            except HTTPException:
                answer = {}
        with closing(sqlite3.connect(folder / "analytics_metrics.sqlite3")) as db:
            db.row_factory = sqlite3.Row
            event = dict(db.execute("SELECT * FROM requests ORDER BY rowid DESC LIMIT 1").fetchone())
        results[case["id"]] = {**score(case, answer), **event}
    signature = hashlib.sha256(SALES.read_bytes() + json.dumps([cases, FACTS, 1]).encode()).hexdigest()
    return dict(version=version, mode=mode, benchmark=signature, cases=results)


def summarize(report):
    for metric in METRICS:
        scores = [r[metric] for r in report["cases"].values() if r[metric] is not None]
        print(f"{metric}: {sum(scores)}/{len(scores)}")


def compare(before, after):
    if before["benchmark"] != after["benchmark"] or before["mode"] != after["mode"]:
        raise ValueError("Comparison requires the same benchmark and provider mode.")
    for report in (before, after):
        print(report["version"], report["mode"])
        summarize(report)
    for key, new in after["cases"].items():
        old = before["cases"][key]
        for metric in METRICS:
            if new[metric] != old[metric]:
                print(f"{key} {metric}: {old[metric]} -> {new[metric]} "
                      f"(route {old['route']} -> {new['route']}, status {old['status']} -> {new['status']})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    start = commands.add_parser("run")
    start.add_argument("--mode", choices=["live", "replay"], default="replay")
    start.add_argument("--version", required=True)
    start.add_argument("--out", type=Path, required=True)
    diff = commands.add_parser("compare")
    diff.add_argument("before", type=Path)
    diff.add_argument("after", type=Path)
    args = parser.parse_args()
    if args.command == "compare":
        compare(json.loads(args.before.read_text()), json.loads(args.after.read_text()))
        return
    with tempfile.TemporaryDirectory() as directory:
        report = run(args.mode, args.version, Path(directory))
    args.out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    summarize(report)


if __name__ == "__main__":
    main()
