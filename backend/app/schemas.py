"""Pydantic v2 schemas for API requests, responses, and database resources."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


HttpMethod = Literal["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]


class KeyValuePair(BaseModel):
    key: str = ""
    value: str = ""
    enabled: bool = True
    description: str = ""


class FormDataItem(BaseModel):
    key: str = ""
    value: str = ""
    type: Literal["text", "file"] = "text"
    enabled: bool = True
    file_name: str | None = None
    file_content_base64: str | None = None
    content_type: str | None = None


class AuthConfig(BaseModel):
    type: Literal["none", "bearer", "basic", "apikey"] = "none"
    bearer_token: str = ""
    basic_username: str = ""
    basic_password: str = ""
    apikey_key: str = ""
    apikey_value: str = ""
    apikey_in: Literal["header", "query"] = "header"


class BodyConfig(BaseModel):
    mode: Literal["none", "raw", "urlencoded", "formdata"] = "none"
    raw_language: Literal["json", "text", "xml", "html"] = "json"
    raw: str = ""
    urlencoded: list[KeyValuePair] = Field(default_factory=list)
    formdata: list[FormDataItem] = Field(default_factory=list)


class RequestSettings(BaseModel):
    timeout_seconds: float = Field(default=30.0, ge=0.5, le=60.0)
    follow_redirects: bool = True
    verify_ssl: bool = True


# --- Collections, Folders, Saved Requests ---


class SavedRequestCreate(BaseModel):
    collection_id: str
    folder_id: str | None = None
    name: str = Field(min_length=1, max_length=200)
    method: HttpMethod = "GET"
    url: str = ""
    params: list[KeyValuePair] = Field(default_factory=list)
    headers: list[KeyValuePair] = Field(default_factory=list)
    auth: AuthConfig = Field(default_factory=AuthConfig)
    body: BodyConfig = Field(default_factory=BodyConfig)
    settings: RequestSettings = Field(default_factory=RequestSettings)


class SavedRequestUpdate(BaseModel):
    folder_id: str | None = None
    name: str | None = Field(default=None, min_length=1, max_length=200)
    method: HttpMethod | None = None
    url: str | None = None
    params: list[KeyValuePair] | None = None
    headers: list[KeyValuePair] | None = None
    auth: AuthConfig | None = None
    body: BodyConfig | None = None
    settings: RequestSettings | None = None


class SavedRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    collection_id: str
    folder_id: str | None
    name: str
    method: str
    url: str
    params: list[dict[str, Any]]
    headers: list[dict[str, Any]]
    auth: dict[str, Any]
    body: dict[str, Any]
    settings: dict[str, Any]
    created_at: datetime
    updated_at: datetime


class FolderCreate(BaseModel):
    collection_id: str
    parent_id: str | None = None
    name: str = Field(min_length=1, max_length=200)


class FolderUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    parent_id: str | None = None


class FolderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    collection_id: str
    parent_id: str | None
    name: str
    created_at: datetime
    updated_at: datetime


class CollectionCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""


class CollectionUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None


class CollectionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str
    created_at: datetime
    updated_at: datetime
    folders: list[FolderOut] = Field(default_factory=list)
    requests: list[SavedRequestOut] = Field(default_factory=list)


# --- Environments ---


class EnvironmentVariable(BaseModel):
    key: str = ""
    value: str = ""
    enabled: bool = True
    is_secret: bool = False


class EnvironmentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    is_active: bool = False
    variables: list[EnvironmentVariable] = Field(default_factory=list)


class EnvironmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    is_active: bool | None = None
    variables: list[EnvironmentVariable] | None = None


class EnvironmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    is_active: bool
    variables: list[dict[str, Any]]
    created_at: datetime
    updated_at: datetime


# --- Proxy Execution ---


class ProxyExecuteRequest(BaseModel):
    method: HttpMethod = "GET"
    url: str = Field(min_length=1)
    params: list[KeyValuePair] = Field(default_factory=list)
    headers: list[KeyValuePair] = Field(default_factory=list)
    auth: AuthConfig = Field(default_factory=AuthConfig)
    body: BodyConfig = Field(default_factory=BodyConfig)
    settings: RequestSettings = Field(default_factory=RequestSettings)
    environment_id: str | None = None
    save_history: bool = True


class CookieItem(BaseModel):
    name: str
    value: str
    domain: str | None = None
    path: str | None = None
    expires: str | None = None
    http_only: bool = False
    secure: bool = False


class ProxyExecuteResponse(BaseModel):
    ok: bool
    status_code: int | None = None
    status_text: str = ""
    headers: list[KeyValuePair] = Field(default_factory=list)
    cookies: list[CookieItem] = Field(default_factory=list)
    body: str = ""
    body_is_base64: bool = False
    content_type: str = ""
    size_bytes: int = 0
    duration_ms: float = 0.0
    resolved_url: str = ""
    redirects: list[str] = Field(default_factory=list)
    error: str | None = None
    history_id: str | None = None


# --- History ---


class HistoryEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    method: str
    url: str
    resolved_url: str
    status_code: int | None
    status_text: str
    duration_ms: float
    size_bytes: int
    error: str | None
    request_snapshot: dict[str, Any]
    response_snapshot: dict[str, Any]
    executed_at: datetime
