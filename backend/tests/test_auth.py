import sqlite3

from fastapi.testclient import TestClient

from backend.api import app


def test_session_lifecycle(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    credentials = {"email": "OWNER@example.test", "password": "test-password"}
    with TestClient(app) as client:
        assert client.get("/api/datasets").status_code == 401
        first_login = client.post("/api/auth/login", json=credentials)
        assert first_login.status_code == 401
        assert "Create an account" in first_login.json()["detail"]
        registration = client.post("/api/auth/register", json=credentials)
        assert registration.status_code == 201
        assert client.post("/api/auth/register", json=credentials).status_code == 409
        assert client.post("/api/auth/login", json={**credentials, "password": "incorrect-pass"}).status_code == 401
        logged = client.post("/api/auth/login", json=credentials)
        client.headers["Authorization"] = "Bearer " + logged.json()["token"]
        assert client.get("/api/auth/me").json() == {"email": "owner@example.test"}
        assert client.post("/api/auth/logout").status_code == 200
        assert client.get("/api/auth/me").status_code == 401
        client.headers["Authorization"] = "Bearer " + registration.json()["token"]
        with sqlite3.connect(tmp_path / "accounts.sqlite3") as db:
            db.execute("UPDATE sessions SET expires=0")
        assert client.get("/api/datasets").status_code == 401
