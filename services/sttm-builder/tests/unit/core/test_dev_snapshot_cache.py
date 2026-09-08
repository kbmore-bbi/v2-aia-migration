from __future__ import annotations

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.dev_snapshot_cache import DevSnapshotCacheMiddleware


def test_auto_mode_records_then_replays_read_response(tmp_path):
    app = FastAPI()
    calls = {"count": 0}

    @app.post("/api/v1/table-selection/databases")
    def databases():
        calls["count"] += 1
        return {"data": [{"database_name": "FOCUS_DB_2"}], "call": calls["count"]}

    app.add_middleware(
        DevSnapshotCacheMiddleware,
        mode="auto",
        directory=str(tmp_path),
        ttl_seconds=3600,
    )
    client = TestClient(app)
    first = client.post(
        "/api/v1/table-selection/databases",
        json={"request_id": "one", "data": {}},
    )
    second = client.post(
        "/api/v1/table-selection/databases",
        json={"request_id": "two", "data": {}},
    )

    assert first.json()["call"] == 1
    assert second.json()["call"] == 1
    assert second.headers["x-workbench-dev-snapshot"] == "hit"
    assert calls["count"] == 1


def test_mutating_or_preview_routes_are_never_cached(tmp_path):
    app = FastAPI()
    calls = {"count": 0}

    @app.post("/api/v1/mapping-sql/preview")
    def preview():
        calls["count"] += 1
        return {"call": calls["count"]}

    app.add_middleware(
        DevSnapshotCacheMiddleware,
        mode="auto",
        directory=str(tmp_path),
        ttl_seconds=3600,
    )
    client = TestClient(app)
    assert client.post("/api/v1/mapping-sql/preview").json()["call"] == 1
    assert client.post("/api/v1/mapping-sql/preview").json()["call"] == 2
    assert not list(tmp_path.glob("*.json"))


def test_replay_mode_returns_clear_miss_without_calling_backend(tmp_path):
    app = FastAPI()

    @app.get("/api/v1/projects")
    def projects():
        raise AssertionError("backend must not run in replay mode on a cache miss")

    app.add_middleware(
        DevSnapshotCacheMiddleware,
        mode="replay",
        directory=str(tmp_path),
        ttl_seconds=3600,
    )
    response = TestClient(app).get("/api/v1/projects")
    assert response.status_code == 503
    assert response.headers["x-workbench-dev-snapshot"] == "miss"
