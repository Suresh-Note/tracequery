from fastapi.testclient import TestClient

from backend.api import app


def test_startup_and_health(tmp_path, monkeypatch):
    data_dir = tmp_path / "data"
    monkeypatch.setenv("DATA_DIR", str(data_dir))
    with TestClient(app) as client:
        assert data_dir.is_dir()
        response = client.get("/api/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok", "service": "TraceQuery"}
