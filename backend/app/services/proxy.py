"""SSRF-safe HTTPX proxy execution service with variable interpolation and history logging."""

import base64
from collections.abc import Callable
import re
import time
from typing import Any
from urllib.parse import parse_qsl, urlencode, urljoin, urlparse, urlunparse

import httpx
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Environment, HistoryEntry
from app.schemas import (
    CookieItem,
    KeyValuePair,
    ProxyExecuteRequest,
    ProxyExecuteResponse,
)
from app.services.security import SSRFError, ValidatedTarget, resolve_and_validate_url

_VAR_PATTERN = re.compile(r"\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}")
_REDIRECT_STATUSES = frozenset({301, 302, 303, 307, 308})


def interpolate_text(text: str, variables: dict[str, str]) -> str:
    """Replace {{var}} placeholders with environment variable values."""
    if not text or not variables:
        return text

    def _replace(match: re.Match[str]) -> str:
        name = match.group(1)
        return variables.get(name, match.group(0))

    return _VAR_PATTERN.sub(_replace, text)


def _load_env_variables(db: Session, environment_id: str | None) -> dict[str, str]:
    if not environment_id:
        return {}
    env = db.get(Environment, environment_id)
    if not env:
        return {}
    result: dict[str, str] = {}
    for item in env.variables or []:
        if item.get("enabled", True) and item.get("key"):
            result[str(item["key"])] = str(item.get("value", ""))
    return result


def _merge_url_params(url: str, params: list[tuple[str, str]]) -> str:
    if not params:
        return url
    parsed = urlparse(url)
    existing = parse_qsl(parsed.query, keep_blank_values=True)
    combined = existing + params
    new_query = urlencode(combined)
    return urlunparse(
        (parsed.scheme, parsed.netloc, parsed.path, parsed.params, new_query, parsed.fragment)
    )


def _build_request_parts(
    payload: ProxyExecuteRequest, variables: dict[str, str]
) -> tuple[str, dict[str, str], dict[str, Any]]:
    raw_url = interpolate_text(payload.url.strip(), variables)
    if not raw_url.startswith(("http://", "https://")) and "://" not in raw_url:
        raw_url = f"https://{raw_url}"

    query_params: list[tuple[str, str]] = [
        (interpolate_text(p.key, variables), interpolate_text(p.value, variables))
        for p in payload.params
        if p.enabled and p.key
    ]

    headers: dict[str, str] = {}
    lower_header_keys: set[str] = set()
    for h in payload.headers:
        if h.enabled and h.key.strip():
            k = interpolate_text(h.key.strip(), variables)
            v = interpolate_text(h.value, variables)
            headers[k] = v
            lower_header_keys.add(k.lower())

    # Apply Auth
    auth = payload.auth
    if auth.type == "bearer" and auth.bearer_token:
        token = interpolate_text(auth.bearer_token, variables)
        headers["Authorization"] = f"Bearer {token}"
        lower_header_keys.add("authorization")
    elif auth.type == "basic":
        user = interpolate_text(auth.basic_username, variables)
        pw = interpolate_text(auth.basic_password, variables)
        encoded = base64.b64encode(f"{user}:{pw}".encode("utf-8")).decode("ascii")
        headers["Authorization"] = f"Basic {encoded}"
        lower_header_keys.add("authorization")
    elif auth.type == "apikey" and auth.apikey_key:
        ak = interpolate_text(auth.apikey_key, variables)
        av = interpolate_text(auth.apikey_value, variables)
        if auth.apikey_in == "query":
            query_params.append((ak, av))
        else:
            headers[ak] = av
            lower_header_keys.add(ak.lower())

    final_url = _merge_url_params(raw_url, query_params)

    # Apply Body
    body_kwargs: dict[str, Any] = {}
    body = payload.body
    if payload.method not in ("GET", "HEAD") and body.mode != "none":
        if body.mode == "raw":
            text_body = interpolate_text(body.raw, variables)
            body_kwargs["content"] = text_body.encode("utf-8")
            if "content-type" not in lower_header_keys:
                lang_ct = {
                    "json": "application/json",
                    "text": "text/plain",
                    "xml": "application/xml",
                    "html": "text/html",
                }.get(body.raw_language, "text/plain")
                headers["Content-Type"] = lang_ct
        elif body.mode == "urlencoded":
            form_pairs = [
                (interpolate_text(item.key, variables), interpolate_text(item.value, variables))
                for item in body.urlencoded
                if item.enabled and item.key
            ]
            body_kwargs["data"] = form_pairs
        elif body.mode == "formdata":
            files_list: list[tuple[str, Any]] = []
            for item in body.formdata:
                if not item.enabled or not item.key:
                    continue
                k = interpolate_text(item.key, variables)
                if item.type == "file" and item.file_content_base64:
                    raw_bytes = base64.b64decode(item.file_content_base64)
                    fname = item.file_name or "upload.bin"
                    ctype = item.content_type or "application/octet-stream"
                    files_list.append((k, (fname, raw_bytes, ctype)))
                else:
                    v = interpolate_text(item.value, variables)
                    files_list.append((k, (None, v)))
            if files_list:
                body_kwargs["files"] = files_list

    return final_url, headers, body_kwargs


def _extract_cookies(response: httpx.Response) -> list[CookieItem]:
    items: list[CookieItem] = []
    for cookie in response.cookies.jar:
        items.append(
            CookieItem(
                name=cookie.name,
                value=cookie.value or "",
                domain=cookie.domain or None,
                path=cookie.path or None,
                expires=str(cookie.expires) if cookie.expires else None,
                http_only=bool(cookie.has_nonstandard_attr("HttpOnly")),
                secure=bool(cookie.secure),
            )
        )
    return items


def _decode_body(raw_bytes: bytes, content_type: str) -> tuple[str, bool]:
    lower_ct = content_type.lower()
    is_likely_text = (
        not raw_bytes
        or "text/" in lower_ct
        or "json" in lower_ct
        or "xml" in lower_ct
        or "javascript" in lower_ct
        or "x-www-form-urlencoded" in lower_ct
        or "svg" in lower_ct
        or lower_ct == ""
    )
    if is_likely_text:
        try:
            return raw_bytes.decode("utf-8"), False
        except UnicodeDecodeError:
            pass
    return base64.b64encode(raw_bytes).decode("ascii"), True


def _persist_history(
    db: Session,
    payload: ProxyExecuteRequest,
    resolved_url: str,
    res: ProxyExecuteResponse,
) -> str | None:
    if not payload.save_history:
        return None
    entry = HistoryEntry(
        method=payload.method,
        url=payload.url,
        resolved_url=resolved_url,
        status_code=res.status_code,
        status_text=res.status_text,
        duration_ms=res.duration_ms,
        size_bytes=res.size_bytes,
        error=res.error,
        request_snapshot=payload.model_dump(mode="json"),
        response_snapshot={
            "status_code": res.status_code,
            "status_text": res.status_text,
            "headers": [h.model_dump() for h in res.headers],
            "cookies": [c.model_dump() for c in res.cookies],
            "body": res.body[:200_000] if not res.body_is_base64 else "",
            "body_is_base64": res.body_is_base64,
            "content_type": res.content_type,
            "size_bytes": res.size_bytes,
            "duration_ms": res.duration_ms,
            "redirects": res.redirects,
            "error": res.error,
        },
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry.id


async def execute_proxy_request(
    db: Session,
    payload: ProxyExecuteRequest,
    *,
    client_factory: Callable[..., httpx.AsyncClient] | None = None,
    url_validator: Callable[[str], ValidatedTarget] = resolve_and_validate_url,
) -> ProxyExecuteResponse:
    """Validate target against SSRF, execute HTTP request via pinned IP, and log history."""
    variables = _load_env_variables(db, payload.environment_id)
    final_url, headers, body_kwargs = _build_request_parts(payload, variables)

    timeout_sec = min(max(payload.settings.timeout_seconds, 0.5), settings.max_timeout)
    started = time.perf_counter()
    redirects_followed: list[str] = []

    try:
        current_url = final_url
        current_method = payload.method
        current_headers = dict(headers)
        current_body = dict(body_kwargs)

        make_client = client_factory or httpx.AsyncClient
        async with make_client(
            verify=payload.settings.verify_ssl,
            timeout=httpx.Timeout(timeout_sec),
            follow_redirects=False,
        ) as client:
            response: httpx.Response | None = None
            raw_bytes = b""

            for hop in range(settings.max_redirects + 1):
                target = url_validator(current_url)
                req_headers = {
                    k: v for k, v in current_headers.items() if k.lower() != "host"
                }
                req_headers["Host"] = target.host_header

                extensions: dict[str, Any] = {}
                if target.scheme == "https":
                    extensions["sni_hostname"] = target.hostname

                req = client.build_request(
                    method=current_method,
                    url=target.pinned_url,
                    headers=req_headers,
                    extensions=extensions,
                    **current_body,
                )

                stream_resp = await client.send(req, stream=True)
                try:
                    if (
                        payload.settings.follow_redirects
                        and stream_resp.status_code in _REDIRECT_STATUSES
                        and "location" in stream_resp.headers
                    ):
                        if hop >= settings.max_redirects:
                            raise SSRFError(
                                f"Exceeded maximum redirect limit ({settings.max_redirects})."
                            )
                        location = stream_resp.headers["location"]
                        next_url = urljoin(current_url, location)
                        redirects_followed.append(next_url)

                        if stream_resp.status_code == 303 or (
                            stream_resp.status_code in (301, 302)
                            and current_method == "POST"
                        ):
                            current_method = "GET"
                            current_body = {}
                            current_headers = {
                                k: v
                                for k, v in current_headers.items()
                                if k.lower() not in ("content-length", "content-type")
                            }
                        current_url = next_url
                        continue

                    chunks: list[bytes] = []
                    total_bytes = 0
                    async for chunk in stream_resp.aiter_bytes():
                        total_bytes += len(chunk)
                        if total_bytes > settings.max_response_bytes:
                            raise ValueError(
                                f"Response exceeded maximum allowed size ({settings.max_response_bytes} bytes)."
                            )
                        chunks.append(chunk)
                    raw_bytes = b"".join(chunks)
                    response = stream_resp
                    break
                finally:
                    await stream_resp.aclose()

        assert response is not None
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        content_type = response.headers.get("content-type", "")
        body_str, is_b64 = _decode_body(raw_bytes, content_type)
        resp_headers = [
            KeyValuePair(key=k, value=v, enabled=True)
            for k, v in response.headers.multi_items()
        ]
        cookies = _extract_cookies(response)

        result = ProxyExecuteResponse(
            ok=True,
            status_code=response.status_code,
            status_text=response.reason_phrase or "",
            headers=resp_headers,
            cookies=cookies,
            body=body_str,
            body_is_base64=is_b64,
            content_type=content_type,
            size_bytes=len(raw_bytes),
            duration_ms=duration_ms,
            resolved_url=current_url,
            redirects=redirects_followed,
            error=None,
        )
    except (SSRFError, ValueError) as exc:
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        result = ProxyExecuteResponse(
            ok=False,
            duration_ms=duration_ms,
            resolved_url=final_url,
            redirects=redirects_followed,
            error=str(exc),
        )
    except httpx.TimeoutException as exc:
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        result = ProxyExecuteResponse(
            ok=False,
            duration_ms=duration_ms,
            resolved_url=final_url,
            redirects=redirects_followed,
            error=f"Request timed out after {timeout_sec}s: {exc}",
        )
    except httpx.HTTPError as exc:
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        result = ProxyExecuteResponse(
            ok=False,
            duration_ms=duration_ms,
            resolved_url=final_url,
            redirects=redirects_followed,
            error=f"HTTP error: {exc}",
        )

    history_id = _persist_history(db, payload, result.resolved_url or final_url, result)
    result.history_id = history_id
    return result
