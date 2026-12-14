from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
import pytest
import requests

from backend.api import app
from backend.services import analytics_agent


@pytest.fixture
def session(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    with TestClient(app) as client:
        res = client.post("/api/auth/register", json={"email":"analyst@example.test","password":"test-password"})
        client.headers["Authorization"] = "Bearer " + res.json()["token"]
        sales = Path(__file__).with_name("fixtures").joinpath("sales.csv").read_bytes()
        assert client.post("/api/clean", files={"file":("sales.csv", sales)}).is_success
        yield client


def test_march_and_minimal_payload(session):
    url = "/api/datasets/sales"
    for term in ("sales", "warehouse"):
        assert session.put(url+"/documentation", json={"term":term, "kind":"metric",
                           "description":f"Approved definition of {term}"}).is_success
    sql = """SELECT region, SUM(sales_inr) AS total FROM dataset_sales
             WHERE order_date >= '2025-03-01' AND order_date < '2025-04-01'
             GROUP BY region ORDER BY total DESC LIMIT 1"""
    question = "Which region had the highest sales in March 2025?"
    with patch.object(analytics_agent.groq_client, "plan", return_value={"action":"query","sql":sql}) as plan:
        res = session.post(url+"/ask", json={"question":question,"allow_hosted":True})
        assert res.json()["result"]["rows"] == [["South",100]]
        view = res.json()["presentation"]
        assert view["headline"] == "Highest total in the result: South — 100."
        assert view["chart"]["data"][0]["x"] == ["South"]
        assert view["chart"]["data"][0]["y"] == [100]
        plan.assert_called_once()
        payload, = plan.call_args.args
        assert payload == {"question":question,"sqlite_table":"dataset_sales",
            "columns":[{"name":n,"type":k} for n,k in [
                ("order_id","text"),("order_date","date"),("region","text"),("product","text"),("sales_inr","integer")]],
            "approved_documentation":[{"kind":"metric","term":"sales","description":"Approved definition of sales"}]}


def test_no_hosted_call_for_clarification_denial_or_missing_dataset(session):
    with patch.object(analytics_agent.groq_client,"plan") as plan:
        assert session.post("/api/datasets/sales/ask", json={"question":"Which region performed best?"}).json()["action"] == "clarify"
        assert session.post("/api/datasets/sales/ask", json={"question":"What are total sales?"}).status_code == 422
        assert session.post("/api/datasets/absent/ask", json={"question":"Total sales?","allow_hosted":True}).status_code == 404
        plan.assert_not_called()


def test_groq_model_selection(session, monkeypatch):
    config = session.get("/api/datasets/analyst/models").json()
    assert config["default"] in config["models"]
    monkeypatch.setenv("GROQ_QWEN_MODEL", "qwen/test-model")
    assert "qwen/test-model" in session.get("/api/datasets/analyst/models").json()["models"]
    monkeypatch.setenv("GROQ_API_KEY", "offline-test")
    url = "/api/datasets/sales/ask"
    body = {"question": "Total sales?", "model": "qwen/test-model"}
    with patch.object(requests, "post") as post:
        assert session.post(url, json=body).status_code == 422
        body["allow_hosted"] = True
        assert session.post(url, json={**body, "model": "unknown"}).status_code == 422
        post.assert_not_called()
        post.return_value.status_code = 200
        post.return_value.json.return_value = {"choices": [{"finish_reason": "stop", "message": {
            "content": '{"action":"query","sql":"SELECT SUM(sales_inr) FROM dataset_sales"}'
        }}]}
        assert session.post(url, json=body).json()["result"]["rows"] == [[520]]
        assert post.call_args.kwargs["json"]["model"] == body["model"]


def test_dataset_count_runs_locally(session):
    with patch.object(analytics_agent.groq_client, "plan") as plan:
        for consent in (False, True):
            response = session.post("/api/datasets/sales/ask", json={
                "question": "How many records are there?", "allow_hosted": consent})
            assert response.json()["presentation"]["headline"] == "This dataset contains 8 records."
        for subject in ("sales", "rows"):
            response = session.post("/api/datasets/sales/ask", json={
                "question": f"How many {subject} are in this dataset?", "allow_hosted": True})
            assert response.is_success
            assert response.json()["result"]["rows"] == [[8]]
            assert response.json()["presentation"]["headline"] == f"This dataset contains 8 {subject}."
            assert response.json()["report_id"]
        plan.assert_not_called()


def test_schema_questions_use_selected_dataset(session):
    assert session.post("/api/clean", files={"file": ("customers.csv", "city,visits\nPune,5\n")}).is_success
    url = "/api/datasets/customers/ask"
    with patch.object(analytics_agent.groq_client, "plan") as planner:
        for question, consent in [("What are the columns is there ?", False),
                                  ("want a list of the column names for the dataset_customers table?", True)]:
            response = session.post(url, json={"question": question, "allow_hosted": consent})
            assert response.is_success
            answer = response.json()
            assert answer["result"]["rows"] == [["city", "text"], ["visits", "integer"]]
            assert answer["sql"] is None
            html = session.get("/api/reports/" + answer["report_id"] + "/download").text
            assert "Column name" in html and "Executed SQL" not in html
        planner.assert_not_called()
        for question in ("Which columns contain missing values?", "List columns from the sales table"):
            assert session.post(url, json={"question":question}).status_code == 422


def test_invalid_plan_and_query_rejection(session):
    for proposed, status in [({"action":"unexpected"},502), ({"action":"query","sql":"DELETE FROM dataset_sales"},422),
                             ({"action":"clarify","question":"Which year?"},200)]:
        with patch.object(analytics_agent.groq_client,"plan",return_value=proposed):
            assert session.post("/api/datasets/sales/ask",json={"question":"Show monthly sales","allow_hosted":True}).status_code == status


def test_exact_group_count_survives_proxy_failure(session, monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "offline-test")
    data = "product_category\nBed\nDesk\nBed\n"
    assert session.post("/api/clean", files={"file": ("rentals.csv", data)}).is_success
    question = "Which product categories have exactly 2 rentals each?"
    url = "/api/datasets/rentals/ask"
    with patch.object(requests, "post", side_effect=requests.exceptions.ProxyError()) as post:
        local = session.post(url, json={"question": question})
        assert local.json()["result"]["rows"] == [["Bed", 2]]
        post.assert_not_called()
        hosted = session.post(url, json={"question": question, "allow_hosted": True})
        post.assert_called_once()
        assert hosted.json()["result"] == local.json()["result"]
        assert "Calculated locally" in hosted.json()["presentation"]["note"]
        filtered = session.post(url, json={"question": question[:-1] + " in June?", "allow_hosted": True})
        assert filtered.status_code == 503


def test_exact_group_count_shows_evidence_when_planner_only_selects_labels(session):
    data = "product_category\n" + "Bed\nStudy Table\nWardrobe\n" * 60 + "Desk\n"
    assert session.post("/api/clean", files={"file": ("rentals.csv", data)}).is_success
    sql = "SELECT product_category FROM dataset_rentals GROUP BY product_category HAVING COUNT(*) = 60"
    with patch.object(analytics_agent.groq_client, "plan", return_value={"action": "query", "sql": sql}):
        answer = session.post("/api/datasets/rentals/ask", json={
            "question": "Which product categories have exactly 60 rentals each?", "allow_hosted": True,
        }).json()

    view = answer["presentation"]
    assert view["headline"] == "Bed, Study Table, and Wardrobe each have exactly 60 rentals."
    assert view["note"] == "180 rentals across 3 matching product categories."
    assert view["labels"] == ["Product category", "Rentals"]
    assert answer["result"]["rows"] == [["Bed", 60], ["Study Table", 60], ["Wardrobe", 60]]
    assert view["chart"]["data"][0]["y"] == [60, 60, 60]
    assert "COUNT(*) AS row_count" in answer["sql"]
    url = "/api/reports/" + answer["report_id"]
    assert session.get(url).json()["payload"]["presentation"] == view
    html = session.get(url + "/download").text
    assert view["headline"] in html and view["note"] in html
    assert '<th scope="col">Rentals</th>' in html and html.count("<td>60</td>") == 3
