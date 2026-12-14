import csv
import json
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest


BACKEND = Path(__file__).resolve().parents[1]
CASES = json.loads((BACKEND / "evals/cases.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def sales_db():
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute("CREATE TABLE sales (order_id TEXT PRIMARY KEY, order_date TEXT, region TEXT, product TEXT, sales_inr INTEGER)")
        with (BACKEND / "tests/fixtures/sales.csv").open(encoding="utf-8", newline="") as source:
            db.executemany(
                "INSERT INTO sales VALUES (:order_id, :order_date, :region, :product, :sales_inr)",
                csv.DictReader(source),
            )
        yield db


@pytest.mark.parametrize("case", CASES, ids=[case["id"] for case in CASES])
def test_reference_answer(sales_db, case):
    rows = sales_db.execute(case["reference_sql"]).fetchall()
    assert [list(row) for row in rows] == case["expected_rows"]
