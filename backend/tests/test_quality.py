from fastapi.testclient import TestClient

from backend.api import app


def test_quality_is_account_scoped(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    with TestClient(app) as client:
        assert client.get("/api/quality").status_code == 401
        for account in ("first", "second"):
            token = client.post("/api/auth/register", json={
                "email": account + "@example.test", "password": "test-password"}).json()["token"]
            client.headers["Authorization"] = "Bearer " + token
            result = client.get("/api/quality").json()
            assert result["activity"] is None
            assert result["benchmarks"]
            if account == "first":
                client.post("/api/datasets/missing/ask", json={"question": "Which region?"})
                stats = client.get("/api/quality").json()["activity"]
                assert stats["requests"] == stats["failures"] == 1
                assert stats["input_tokens"] is None
