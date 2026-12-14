from fastapi.testclient import TestClient

from backend.api import app
from backend.storage import query_executor


def sign_up(client, name):
    response = client.post("/api/auth/register", json={"email": name+"@example.test", "password": "test-password"})
    return {"Authorization": "Bearer " + response.json()["token"]}


def test_dataset_boundaries_and_limits(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    with TestClient(app) as client:
        alice, bob = sign_up(client, "alice"), sign_up(client, "bob")

        def upload(owner, name, raw):
            response = client.post("/api/clean", headers=owner, files={"file": (name+".csv",raw)})
            assert response.status_code == 200

        def query(sql, owner=alice, name="orders"):
            return client.post(f"/api/datasets/{name}/query", headers=owner, json={"sql": sql})

        upload(alice, "orders", b"amount\n10\n20\n")
        upload(alice, "other", b"amount\n90\n")
        assert query("SELECT SUM(amount) FROM dataset_orders").json()["rows"] == [[30]]
        assert query("SELECT COUNT(*) FROM dataset_orders").json()["rows"] == [[2]]
        assert query("SELECT amount FROM dataset_other").status_code == 422
        assert query("SELECT amount FROM dataset_orders", bob).status_code == 404
        for path in ["datasets/orders/preview", "download/cleaned_orders.csv", "cleaned-preview/cleaned_orders.csv"]:
            assert client.get("/api/"+path, headers=bob).status_code == 404
            assert client.get("/api/"+path).status_code == 401
        assert client.delete("/api/datasets/orders", headers=bob).status_code == 404
        upload(bob, "orders", b"amount\n75\n")
        assert query("SELECT amount FROM dataset_orders", bob).json()["rows"] == [[75]]
        assert query("DELETE FROM dataset_orders").status_code == 422
        assert query("SELECT SUM(amount) FROM dataset_orders").json()["rows"] == [[30]]
        monkeypatch.setattr(query_executor, "MAX_ROWS", 1)
        assert "limit" in query("SELECT amount FROM dataset_orders").json()["detail"]
        monkeypatch.setattr(query_executor, "TIMEOUT", 0)
        assert "time limit" in query("SELECT amount FROM dataset_orders").json()["detail"]


def test_in_progress_query_is_interrupted(tmp_path, monkeypatch):
    from backend.storage.datasets import publish
    import pytest
    from fastapi import HTTPException
    publish(tmp_path, "numbers", ["n"], ["integer"], [[i] for i in range(500)])
    monkeypatch.setattr(query_executor, "TIMEOUT", 0.002)
    with pytest.raises(HTTPException, match="time limit"):
        query_executor.execute(tmp_path, "numbers", "SELECT SUM(a.n + b.n + c.n) FROM dataset_numbers a, dataset_numbers b, dataset_numbers c")

def test_result_byte_limit(tmp_path, monkeypatch):
    import pytest
    from fastapi import HTTPException
    from backend.storage.datasets import publish
    publish(tmp_path, "notes", ["note"], ["text"], [["x" * 60], ["x" * 60]])
    monkeypatch.setattr(query_executor, "MAX_BYTES", 200)
    with pytest.raises(HTTPException, match="limit"):
        query_executor.execute(tmp_path, "notes", "SELECT note, note FROM dataset_notes")
