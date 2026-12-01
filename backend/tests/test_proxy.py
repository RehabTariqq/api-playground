"""Tests for HTTPX proxy execution, auth, body modes, redirects, and history."""

import base64
import socket

import httpx
import pytest
from sqlalchemy.orm import Session

from app.models import Environment, HistoryEntry
from app.schemas import (
    AuthConfig,
    BodyConfig,
    FormDataItem,
    KeyValuePair,
    ProxyExecuteRequest,
    RequestSettings,
)
from app.services.proxy import execute_proxy_request


def _mock_public_dns(monkeypatch: pytest.MonkeyPatch):
    def fake_getaddrinfo(host, port, type=None):
        if host in ("127.0.0.1", "localhost") or host.endswith(".internal"):
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", port or 80))]
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port or 443))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)


@pytest.mark.asyncio
async def test_proxy_env_interpolation_auth_and_history(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
):
    _mock_public_dns(monkeypatch)
    env = Environment(
        name="TestEnv",
        is_active=True,
        variables=[
            {"key": "baseUrl", "value": "https://api.example.com", "enabled": True, "is_secret": False},
            {"key": "token", "value": "secret-jwt", "enabled": True, "is_secret": True},
        ],
    )
    db_session.add(env)
    db_session.commit()

    captured: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["host"] = request.headers.get("host")
        captured["auth"] = request.headers.get("authorization")
        captured["sni"] = request.extensions.get("sni_hostname")
        captured["body"] = request.content.decode("utf-8")
        return httpx.Response(
            200,
            json={"received": True},
            headers={"Set-Cookie": "session=abc123; Path=/; HttpOnly"},
        )

    transport = httpx.MockTransport(handler)
    payload = ProxyExecuteRequest(
        method="POST",
        url="{{baseUrl}}/items",
        params=[KeyValuePair(key="page", value="2", enabled=True)],
        auth=AuthConfig(type="bearer", bearer_token="{{token}}"),
        body=BodyConfig(mode="raw", raw_language="json", raw='{"hello":"world"}'),
        environment_id=env.id,
    )

    res = await execute_proxy_request(
        db_session,
        payload,
        client_factory=lambda **kw: httpx.AsyncClient(transport=transport, **kw),
    )

    assert res.ok is True
    assert res.status_code == 200
    assert captured["url"] == "https://93.184.216.34/items?page=2"
    assert captured["host"] == "api.example.com"
    assert captured["sni"] == "api.example.com"
    assert captured["auth"] == "Bearer secret-jwt"
    assert captured["body"] == '{"hello":"world"}'
    assert res.history_id is not None
    assert db_session.get(HistoryEntry, res.history_id) is not None


@pytest.mark.asyncio
async def test_proxy_blocks_ssrf_redirect(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
):
    _mock_public_dns(monkeypatch)

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            302,
            headers={"Location": "http://169.254.169.254/latest/meta-data/"},
        )

    transport = httpx.MockTransport(handler)
    payload = ProxyExecuteRequest(
        method="GET",
        url="https://api.example.com/redirect",
        settings=RequestSettings(follow_redirects=True),
    )

    res = await execute_proxy_request(
        db_session,
        payload,
        client_factory=lambda **kw: httpx.AsyncClient(transport=transport, **kw),
    )

    assert res.ok is False
    assert res.error is not None
    assert "restricted IP" in res.error or "Blocked" in res.error


@pytest.mark.asyncio
async def test_proxy_multipart_formdata_file_upload(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
):
    _mock_public_dns(monkeypatch)
    seen_ct = ""
    seen_body = b""

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal seen_ct, seen_body
        seen_ct = request.headers.get("content-type", "")
        seen_body = request.read()
        return httpx.Response(201, text="uploaded")

    transport = httpx.MockTransport(handler)
    b64 = base64.b64encode(b"hello-file").decode("ascii")
    payload = ProxyExecuteRequest(
        method="POST",
        url="https://api.example.com/upload",
        body=BodyConfig(
            mode="formdata",
            formdata=[
                FormDataItem(key="note", value="test", type="text", enabled=True),
                FormDataItem(
                    key="file",
                    type="file",
                    enabled=True,
                    file_name="demo.txt",
                    file_content_base64=b64,
                    content_type="text/plain",
                ),
            ],
        ),
    )

    res = await execute_proxy_request(
        db_session,
        payload,
        client_factory=lambda **kw: httpx.AsyncClient(transport=transport, **kw),
    )

    assert res.ok is True
    assert res.status_code == 201
    assert "multipart/form-data" in seen_ct
    assert b"hello-file" in seen_body
    assert b"demo.txt" in seen_body
