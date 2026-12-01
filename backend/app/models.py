"""SQLAlchemy ORM models for collections, folders, requests, environments, and history."""

from datetime import datetime, timezone
import uuid

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class Collection(Base):
    """Top-level collection grouping folders and saved requests."""

    __tablename__ = "collections"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    folders: Mapped[list["Folder"]] = relationship(
        "Folder",
        back_populates="collection",
        cascade="all, delete-orphan",
        order_by="Folder.name",
    )
    requests: Mapped[list["SavedRequest"]] = relationship(
        "SavedRequest",
        back_populates="collection",
        cascade="all, delete-orphan",
        order_by="SavedRequest.name",
    )


class Folder(Base):
    """Folder inside a collection, supporting optional nesting via parent_id."""

    __tablename__ = "folders"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    collection_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("collections.id", ondelete="CASCADE"), nullable=False
    )
    parent_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("folders.id", ondelete="CASCADE"), nullable=True
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    collection: Mapped["Collection"] = relationship("Collection", back_populates="folders")
    parent: Mapped["Folder | None"] = relationship(
        "Folder", remote_side=[id], back_populates="children"
    )
    children: Mapped[list["Folder"]] = relationship(
        "Folder", back_populates="parent", cascade="all, delete-orphan"
    )
    requests: Mapped[list["SavedRequest"]] = relationship(
        "SavedRequest", back_populates="folder", cascade="all, delete-orphan"
    )


class SavedRequest(Base):
    """Persisted API request definition inside a collection (and optional folder)."""

    __tablename__ = "saved_requests"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    collection_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("collections.id", ondelete="CASCADE"), nullable=False
    )
    folder_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("folders.id", ondelete="CASCADE"), nullable=True
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    method: Mapped[str] = mapped_column(String(16), default="GET", nullable=False)
    url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    params: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    headers: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    auth: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    body: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    settings: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    collection: Mapped["Collection"] = relationship("Collection", back_populates="requests")
    folder: Mapped["Folder | None"] = relationship("Folder", back_populates="requests")


class Environment(Base):
    """Named variable environment for {{variable}} interpolation."""

    __tablename__ = "environments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(200), nullable=False, unique=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    variables: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )


class HistoryEntry(Base):
    """Execution log entry persisted for every proxy request."""

    __tablename__ = "history_entries"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    method: Mapped[str] = mapped_column(String(16), nullable=False)
    url: Mapped[str] = mapped_column(Text, nullable=False)
    resolved_url: Mapped[str] = mapped_column(Text, nullable=False)
    status_code: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status_text: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    duration_ms: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    request_snapshot: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    response_snapshot: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    executed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
