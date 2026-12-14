from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.api import app
from backend.services.analytics_agent import groq_client


def register(client, email):
    response = client.post("/api/auth/register", json={"email": email, "password": "report-password"})
    client.headers["Authorization"] = "Bearer " + response.json()["token"]


def test_report_survives_replacement_and_is_private(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    sql = "SELECT region, SUM(sales) AS sales FROM dataset_sales GROUP BY region"
    question = "Compare sales by region <script>unsafe()</script>"
    with TestClient(app) as client:
        register(client, "owner@example.test")
        def upload(amount):
            data = f"region,sales\nSouth,{amount}\n"
            assert client.post("/api/clean", files={"file": ("sales.csv", data)}).is_success
        upload(100)
        with patch.object(groq_client, "plan", return_value={"action": "query", "sql": sql}) as plan:
            answer = client.post("/api/datasets/sales/ask", json={
                "question": question, "allow_hosted": True}).json()
            url = "/api/reports/" + answer["report_id"]
            upload(999)
            listing = client.get("/api/reports?type=analytics").json()["reports"]
            assert listing[0]["id"] == answer["report_id"]
            report = client.get(url).json()
            assert report["title"] == question and report["table_name"] == "sales"
            assert report["payload"]["result"]["rows"] == [["South", 100]]
            assert report["payload"]["presentation"] == answer["presentation"]
            assert report["payload"]["sql"] == sql
            download = client.get(url + "/download")
            assert download.headers["content-disposition"].startswith("attachment;")
            assert "<td>100</td>" in download.text and "<td>999</td>" not in download.text
            assert "<script>unsafe()</script>" not in download.text
            assert "Plotly.newPlot" in download.text
            plan.assert_called_once()
        register(client, "other@example.test")
        assert client.get("/api/reports").json() == {"reports": []}
        for path in (url, url + "/download"):
            assert client.get(path).status_code == 404
        assert client.delete(url).status_code == 404
