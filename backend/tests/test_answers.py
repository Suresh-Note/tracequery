from backend.services.answers import present


def view(columns, rows, question="Compare sales"):
    return present({"columns": columns, "rows": rows, "row_count": len(rows)}, question)


def test_tied_low_with_missing_value_and_zero():
    answer = view(["region", "sales"], [["East", None], ["North", 0], ["South", 0]], "Lowest sales?")
    assert "North, South (tie) — 0" in answer["headline"]
    assert answer["chart"]["data"][0]["y"] == [None, 0, 0]
    assert "missing" in answer["note"]


def test_trend_sorted_and_gap_preserved():
    rows = [["2025-03", 20], ["2025-01", 10], ["2025-02", None]]
    trace = view(["month", "sales"], rows)["chart"]["data"][0]
    assert trace["type"] == "scatter" and trace["connectgaps"] is False
    assert trace["x"] == ["2025-01", "2025-02", "2025-03"]
    assert trace["y"] == [10, None, 20]
    assert rows[0][0] == "2025-03"


def test_empty_and_null_aggregate_and_zero_count():
    assert "No rows matched" in view(["sales"], [])["headline"]
    assert "No value" in view(["sales"], [[None]])["headline"]
    assert view(["count"], [[0]])["headline"] == "count: 0."


def test_ambiguous_dimensions_keep_table_only():
    assert view(["region", "sales"], [["East", 10], ["East", 2]])["chart"] is None
    assert view(["region", "sales"], [[None, 10]])["chart"] is None
