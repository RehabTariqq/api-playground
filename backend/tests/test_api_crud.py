"""Integration tests for Collections, Folders, Requests, Environments, History, and Postman I/O."""

from fastapi.testclient import TestClient


def test_collections_folders_and_requests_crud(client: TestClient):
    # Create collection
    col_res = client.post("/api/collections", json={"name": "Users API", "description": "Core"})
    assert col_res.status_code == 201
    col_id = col_res.json()["id"]

    # Create folder & subfolder
    folder_res = client.post("/api/folders", json={"collection_id": col_id, "name": "v1"})
    assert folder_res.status_code == 201
    folder_id = folder_res.json()["id"]

    sub_res = client.post(
        "/api/folders",
        json={"collection_id": col_id, "parent_id": folder_id, "name": "Admin"},
    )
    assert sub_res.status_code == 201

    # Create saved request
    req_res = client.post(
        "/api/requests",
        json={
            "collection_id": col_id,
            "folder_id": folder_id,
            "name": "List Users",
            "method": "GET",
            "url": "https://api.example.com/users",
            "params": [{"key": "limit", "value": "10", "enabled": True}],
            "headers": [],
            "auth": {"type": "none"},
            "body": {"mode": "none"},
            "settings": {"timeout_seconds": 30, "follow_redirects": True, "verify_ssl": True},
        },
    )
    assert req_res.status_code == 201
    req_id = req_res.json()["id"]

    # Update request
    upd_res = client.patch(f"/api/requests/{req_id}", json={"method": "POST", "name": "Create User"})
    assert upd_res.status_code == 200
    assert upd_res.json()["method"] == "POST"
    assert upd_res.json()["name"] == "Create User"

    # Export Postman v2.1 and re-import
    exp_res = client.get(f"/api/collections/{col_id}/export")
    assert exp_res.status_code == 200
    exported = exp_res.json()
    assert exported["info"]["name"] == "Users API"

    imp_res = client.post("/api/collections/import", json=exported)
    assert imp_res.status_code == 201
    imported = imp_res.json()
    assert len(imported["folders"]) == 2
    assert len(imported["requests"]) == 1

    # Delete original collection cascades
    del_res = client.delete(f"/api/collections/{col_id}")
    assert del_res.status_code == 204


def test_environments_crud_and_activation(client: TestClient):
    e1 = client.post(
        "/api/environments",
        json={
            "name": "Dev",
            "is_active": True,
            "variables": [{"key": "host", "value": "https://dev.example.com", "enabled": True, "is_secret": False}],
        },
    )
    assert e1.status_code == 201
    e1_id = e1.json()["id"]

    e2 = client.post("/api/environments", json={"name": "Prod", "is_active": False, "variables": []})
    assert e2.status_code == 201
    e2_id = e2.json()["id"]

    # Duplicate name rejected
    dup = client.post("/api/environments", json={"name": "Dev", "variables": []})
    assert dup.status_code == 409

    # Activate e2 deactivates e1
    act = client.post(f"/api/environments/{e2_id}/activate")
    assert act.status_code == 200
    assert act.json()["is_active"] is True

    envs = {e["id"]: e for e in client.get("/api/environments").json()}
    assert envs[e1_id]["is_active"] is False
    assert envs[e2_id]["is_active"] is True


def test_proxy_endpoint_blocks_localhost_and_logs_history(client: TestClient):
    resp = client.post(
        "/api/proxy/execute",
        json={
            "method": "GET",
            "url": "http://127.0.0.1:8000/api/health",
            "save_history": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["ok"] is False
    assert "restricted IP" in data["error"]

    hist = client.get("/api/history").json()
    assert len(hist) == 1
    assert hist[0]["id"] == data["history_id"]

    # Delete & clear history
    assert client.delete(f"/api/history/{hist[0]['id']}").status_code == 204
    assert client.get("/api/history").json() == []
