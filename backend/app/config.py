"""Application configuration loaded from environment variables."""

import os
from dataclasses import dataclass, field


def _parse_origins(raw: str) -> list[str]:
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


@dataclass(frozen=True)
class Settings:
    """Centralized backend settings."""

    db_url: str = field(
        default_factory=lambda: os.getenv(
            "API_PLAYGROUND_DB_URL", "sqlite:///./api_playground.db"
        )
    )
    cors_origins: list[str] = field(
        default_factory=lambda: _parse_origins(
            os.getenv(
                "API_PLAYGROUND_CORS_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173",
            )
        )
    )
    max_response_bytes: int = field(
        default_factory=lambda: int(
            os.getenv("API_PLAYGROUND_MAX_RESPONSE_BYTES", str(10 * 1024 * 1024))
        )
    )
    default_timeout: float = field(
        default_factory=lambda: float(
            os.getenv("API_PLAYGROUND_DEFAULT_TIMEOUT", "30.0")
        )
    )
    max_timeout: float = field(
        default_factory=lambda: float(
            os.getenv("API_PLAYGROUND_MAX_TIMEOUT", "60.0")
        )
    )
    max_redirects: int = field(
        default_factory=lambda: int(
            os.getenv("API_PLAYGROUND_MAX_REDIRECTS", "10")
        )
    )


settings = Settings()
