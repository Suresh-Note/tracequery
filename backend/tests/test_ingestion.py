from io import BytesIO
import sqlite3

from fastapi.testclient import TestClient
from openpyxl import Workbook
import pytest

from backend.api import app
from backend.storage.datasets import publish


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    with TestClient(app) as session:
        response = session.post("/api/auth/register", json={"email": "import@example.test", "password": "local-test-pass"})
        session.headers["Authorization"] = "Bearer " + response.json()["token"]
        yield session


def upload(client, action, payload, filename="Orders.csv", **options):
    return client.post("/api/" + action, files={"file": (filename, payload)}, **options)


CSV = b"Order ID, sales ,region\n00123,10, South \n00123,10,South\n00456,,NA\n"


def test_audit_and_approved_clean(client):
    audit = upload(client, "check-data", CSV).json()
    assert audit["column_types"] == {"order_id": "text", "sales": "integer", "region": "text"}
    assert (audit["raw_rows"], audit["total_missing"], audit["duplicate_count"]) == (3, 1, 1)
    assert audit["preview"][0] == ["00123", 10, "South"]
    assert client.get("/api/datasets").json() == {"tables": []}
    result = upload(client, "clean", CSV).json()
    assert (result["cleaned_rows"], result["missing_remaining"]) == (3, 1)
    result = upload(client, "clean?remove_duplicates=true", CSV,
                    data={"replacements": '{"sales":"0"}'}).json()
    assert result["duplicates_removed"] == 1
    assert result["filled_by_column"] == {"sales": 1}
    page = client.get("/api/datasets/orders/preview").json()
    assert page["rows"] == [["00123", 10, "South"], ["00456", 0, "NA"]]
    assert client.get("/api/cleaned-preview/cleaned_orders.csv").json() == page
    assert "00456,0,NA" in client.get("/api/download/cleaned_orders.csv").text
    assert client.delete("/api/datasets/orders").status_code == 200
    assert client.get("/api/datasets/orders/preview").status_code == 404


def test_xlsx_padded_identifier_and_missing_cell(client):
    book = Workbook()
    sheet = book.active
    sheet.append(["Code", "Quantity"])
    sheet.append([123, 0])
    sheet["A2"].number_format = "00000"
    sheet.append(["00004"])
    data = BytesIO()
    book.save(data)
    result = upload(client, "check-data", data.getvalue(), "sample.xlsx").json()
    assert result["preview"] == [["00123", 0], ["00004", None]]
    assert result["total_missing"] == 1


@pytest.mark.parametrize("invalid", [b"a,b\n1,2,3", b"A B,A_B\n1,2", b""])
def test_failed_replacement_keeps_saved_rows(client, invalid):
    assert upload(client, "clean", CSV).status_code == 200
    original = client.get("/api/datasets/orders/preview").json()
    assert upload(client, "clean", invalid).status_code == 422
    assert upload(client, "clean", CSV, data={"replacements": '{"sales":"unknown"}'}).status_code == 422
    assert client.get("/api/datasets/orders/preview").json() == original


def test_transaction_rollback_after_table_replacement(tmp_path):
    publish(tmp_path, "orders", ["id"], ["text"], [["001"]])
    with pytest.raises(sqlite3.ProgrammingError):
        publish(tmp_path, "orders", ["id"], ["text"], [["002"], ["too", "many"]])
    with sqlite3.connect(tmp_path / "datasets.sqlite3") as db:
        assert db.execute("SELECT * FROM dataset_orders").fetchall() == [("001",)]


def test_active_rental_rule_and_duration(client):
    rentals = b"Status,Start Date,End Date\nActive,2025-01-01,\nActive,2025-01-01,\nclosed,2025-01-01,\nClosed,2025-01-01,2025-01-06\n"
    profile = upload(client, "check-data", rentals).json()
    groups = profile["end_date_by_status"]
    assert (groups["active"]["count"], groups["active"]["unique_count"]) == (2, 1)
    assert groups["closed"]["records"][0]["number"] == 3
    saved = upload(client, "clean?remove_duplicates=true", rentals, data={"allow_active_blank": "true"}).json()
    assert (saved["expected_blanks"], saved["needs_review"], saved["missing_remaining"]) == (1, 1, 2)
    rejected = upload(client, "clean", rentals, data={"allow_active_blank": "true",
                      "replacements": '{"End Date":"2025-01-10"}'})
    assert rejected.status_code == 422
    response = client.post("/api/datasets/orders/ask", json={"question": "What is the average completed rental duration?"})
    assert response.json()["result"]["rows"] == [[5.0, 1, 1]]
    assert "excluded 1" in response.json()["presentation"]["headline"]
    upload(client, "clean", rentals)
    assert client.get("/api/datasets/orders/documentation").json()["notes"] == []
