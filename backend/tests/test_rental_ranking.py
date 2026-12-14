from unittest.mock import patch

from backend.services.analytics_agent import ask
from backend.storage.datasets import publish


def test_closed_rental_ranking_preserves_ties_and_chart(tmp_path):
    columns = ["product_category", "status", "start_date", "end_date"]
    rows = [
        ["Bed", "closed", "2026-01-01", "2026-01-07"],
        ["Bed", "closed", "2026-01-01", "2026-01-05"],
        ["AC", "Closed", "2026-01-01", "2026-01-06"],
        ["Sofa", "completed", "2026-01-01", "2026-01-02"],
        ["Desk", "active", "2026-01-01", "2026-02-01"],
        ["Desk", "closed", "2026-01-01", None],
    ]
    publish(tmp_path, "rentals", columns, ["text", "text", "date", "date"], rows)
    with patch("backend.llm.groq_client.plan") as planner:
        result = ask(tmp_path, "rentals", "Which product categories have the longest average completed rental duration?  suggest chart", True)
        planner.assert_not_called()
    assert result["result"]["rows"] == [("AC", 5), ("Bed", 5), ("Sofa", 1)]
    assert "AC, Bed (5.00 days)" in result["presentation"]["headline"]
    trace = result["presentation"]["chart"]["data"][0]
    assert (trace["type"], trace["x"], trace["y"]) == ("bar", ["AC", "Bed", "Sofa"], [5, 5, 1])
