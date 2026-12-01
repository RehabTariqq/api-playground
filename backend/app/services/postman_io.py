"""Postman Collection v2.1 import and export helpers."""

from typing import Any
import uuid

from sqlalchemy.orm import Session

from app.models import Collection, Folder, SavedRequest


def export_collection_v21(collection: Collection) -> dict[str, Any]:
    """Serialize a Collection (with folders and requests) to Postman Collection v2.1 JSON."""
    folder_map: dict[str, list[Folder]] = {}
    for folder in collection.folders:
        key = folder.parent_id or "__root__"
        folder_map.setdefault(key, []).append(folder)

    req_by_folder: dict[str, list[SavedRequest]] = {}
    for req in collection.requests:
        key = req.folder_id or "__root__"
        req_by_folder.setdefault(key, []).append(req)

    def _to_postman_request(req: SavedRequest) -> dict[str, Any]:
        headers = [
            {"key": h.get("key", ""), "value": h.get("value", ""), "disabled": not h.get("enabled", True)}
            for h in (req.headers or [])
        ]
        query = [
            {"key": p.get("key", ""), "value": p.get("value", ""), "disabled": not p.get("enabled", True)}
            for p in (req.params or [])
        ]
        body_cfg = req.body or {}
        mode = body_cfg.get("mode", "none")
        pm_body: dict[str, Any] = {}
        if mode == "raw":
            pm_body = {
                "mode": "raw",
                "raw": body_cfg.get("raw", ""),
                "options": {"raw": {"language": body_cfg.get("raw_language", "json")}},
            }
        elif mode == "urlencoded":
            pm_body = {
                "mode": "urlencoded",
                "urlencoded": [
                    {
                        "key": item.get("key", ""),
                        "value": item.get("value", ""),
                        "disabled": not item.get("enabled", True),
                    }
                    for item in body_cfg.get("urlencoded", [])
                ],
            }
        elif mode == "formdata":
            pm_body = {
                "mode": "formdata",
                "formdata": [
                    {
                        "key": item.get("key", ""),
                        "value": item.get("value", ""),
                        "type": item.get("type", "text"),
                        "disabled": not item.get("enabled", True),
                    }
                    for item in body_cfg.get("formdata", [])
                ],
            }

        auth_cfg = req.auth or {}
        auth_type = auth_cfg.get("type", "none")
        pm_auth: dict[str, Any] | None = None
        if auth_type == "bearer":
            pm_auth = {
                "type": "bearer",
                "bearer": [{"key": "token", "value": auth_cfg.get("bearer_token", ""), "type": "string"}],
            }
        elif auth_type == "basic":
            pm_auth = {
                "type": "basic",
                "basic": [
                    {"key": "username", "value": auth_cfg.get("basic_username", ""), "type": "string"},
                    {"key": "password", "value": auth_cfg.get("basic_password", ""), "type": "string"},
                ],
            }
        elif auth_type == "apikey":
            pm_auth = {
                "type": "apikey",
                "apikey": [
                    {"key": "key", "value": auth_cfg.get("apikey_key", ""), "type": "string"},
                    {"key": "value", "value": auth_cfg.get("apikey_value", ""), "type": "string"},
                    {"key": "in", "value": auth_cfg.get("apikey_in", "header"), "type": "string"},
                ],
            }

        pm_req: dict[str, Any] = {
            "method": req.method,
            "header": headers,
            "url": {"raw": req.url, "query": query},
        }
        if pm_body:
            pm_req["body"] = pm_body
        if pm_auth:
            pm_req["auth"] = pm_auth

        return {"name": req.name, "request": pm_req}

    def _build_items(parent_key: str) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        for folder in folder_map.get(parent_key, []):
            items.append(
                {
                    "name": folder.name,
                    "item": _build_items(folder.id),
                }
            )
        for req in req_by_folder.get(parent_key, []):
            items.append(_to_postman_request(req))
        return items

    return {
        "info": {
            "_postman_id": collection.id,
            "name": collection.name,
            "description": collection.description,
            "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
        },
        "item": _build_items("__root__"),
    }


def _parse_postman_auth(pm_auth: dict[str, Any] | None) -> dict[str, Any]:
    if not pm_auth or not isinstance(pm_auth, dict):
        return {"type": "none"}
    auth_type = pm_auth.get("type", "none")
    if auth_type == "bearer":
        entries = {e.get("key"): e.get("value", "") for e in pm_auth.get("bearer", []) if isinstance(e, dict)}
        return {"type": "bearer", "bearer_token": str(entries.get("token", ""))}
    if auth_type == "basic":
        entries = {e.get("key"): e.get("value", "") for e in pm_auth.get("basic", []) if isinstance(e, dict)}
        return {
            "type": "basic",
            "basic_username": str(entries.get("username", "")),
            "basic_password": str(entries.get("password", "")),
        }
    if auth_type == "apikey":
        entries = {e.get("key"): e.get("value", "") for e in pm_auth.get("apikey", []) if isinstance(e, dict)}
        return {
            "type": "apikey",
            "apikey_key": str(entries.get("key", "")),
            "apikey_value": str(entries.get("value", "")),
            "apikey_in": str(entries.get("in", "header")),
        }
    return {"type": "none"}


def import_collection_v21(db: Session, payload: dict[str, Any]) -> Collection:
    """Import a Postman Collection v2.1 JSON document into SQLite."""
    info = payload.get("info") or {}
    name = str(info.get("name") or "Imported Collection").strip() or "Imported Collection"
    description = str(info.get("description") or "")

    collection = Collection(id=str(uuid.uuid4()), name=name, description=description)
    db.add(collection)
    db.flush()

    def _walk_items(items: list[Any], parent_folder_id: str | None) -> None:
        for item in items:
            if not isinstance(item, dict):
                continue
            if "item" in item and isinstance(item["item"], list):
                folder = Folder(
                    id=str(uuid.uuid4()),
                    collection_id=collection.id,
                    parent_id=parent_folder_id,
                    name=str(item.get("name") or "Folder"),
                )
                db.add(folder)
                db.flush()
                _walk_items(item["item"], folder.id)
            elif "request" in item and isinstance(item["request"], dict):
                pm_req = item["request"]
                url_obj = pm_req.get("url", "")
                if isinstance(url_obj, dict):
                    raw_url = str(url_obj.get("raw") or "")
                    query_items = [
                        {
                            "key": str(q.get("key", "")),
                            "value": str(q.get("value", "")),
                            "enabled": not bool(q.get("disabled", False)),
                            "description": str(q.get("description", "")),
                        }
                        for q in (url_obj.get("query") or [])
                        if isinstance(q, dict)
                    ]
                else:
                    raw_url = str(url_obj or "")
                    query_items = []

                headers = [
                    {
                        "key": str(h.get("key", "")),
                        "value": str(h.get("value", "")),
                        "enabled": not bool(h.get("disabled", False)),
                        "description": str(h.get("description", "")),
                    }
                    for h in (pm_req.get("header") or [])
                    if isinstance(h, dict)
                ]

                pm_body = pm_req.get("body") or {}
                body_mode = pm_body.get("mode", "none") if isinstance(pm_body, dict) else "none"
                body_cfg: dict[str, Any] = {"mode": "none", "raw_language": "json", "raw": "", "urlencoded": [], "formdata": []}
                if body_mode == "raw":
                    lang = (
                        pm_body.get("options", {}).get("raw", {}).get("language", "json")
                        if isinstance(pm_body.get("options"), dict)
                        else "json"
                    )
                    if lang not in ("json", "text", "xml", "html"):
                        lang = "text"
                    body_cfg["mode"] = "raw"
                    body_cfg["raw_language"] = lang
                    body_cfg["raw"] = str(pm_body.get("raw") or "")
                elif body_mode == "urlencoded":
                    body_cfg["mode"] = "urlencoded"
                    body_cfg["urlencoded"] = [
                        {
                            "key": str(f.get("key", "")),
                            "value": str(f.get("value", "")),
                            "enabled": not bool(f.get("disabled", False)),
                            "description": "",
                        }
                        for f in (pm_body.get("urlencoded") or [])
                        if isinstance(f, dict)
                    ]
                elif body_mode == "formdata":
                    body_cfg["mode"] = "formdata"
                    body_cfg["formdata"] = [
                        {
                            "key": str(f.get("key", "")),
                            "value": str(f.get("value", "")),
                            "type": "file" if f.get("type") == "file" else "text",
                            "enabled": not bool(f.get("disabled", False)),
                        }
                        for f in (pm_body.get("formdata") or [])
                        if isinstance(f, dict)
                    ]

                saved = SavedRequest(
                    id=str(uuid.uuid4()),
                    collection_id=collection.id,
                    folder_id=parent_folder_id,
                    name=str(item.get("name") or "Untitled Request"),
                    method=str(pm_req.get("method") or "GET").upper(),
                    url=raw_url,
                    params=query_items,
                    headers=headers,
                    auth=_parse_postman_auth(pm_req.get("auth")),
                    body=body_cfg,
                    settings={"timeout_seconds": 30.0, "follow_redirects": True, "verify_ssl": True},
                )
                db.add(saved)

    _walk_items(payload.get("item") or [], None)
    db.commit()
    db.refresh(collection)
    return collection
