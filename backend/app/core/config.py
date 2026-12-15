"""Application configuration using Pydantic Settings without exposing secrets."""

from __future__ import annotations

import logging
from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger("vitalpulse.config")

_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"


def _normalize_database_url(raw_url: str) -> str:
    """Normalize Postgres connection URLs to use psycopg v3 driver."""
    if raw_url.startswith("postgres://"):
        return "postgresql+psycopg://" + raw_url[len("postgres://") :]
    if raw_url.startswith("postgresql://") and "+psycopg" not in raw_url:
        return "postgresql+psycopg://" + raw_url[len("postgresql://") :]
    return raw_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_ENV_PATH),
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    app_name: str = Field(default="AI Health & Fitness Planner API", alias="APP_NAME")
    environment: str = Field(default="development", alias="ENVIRONMENT")
    frontend_origin: str = Field(
        default="",
        validation_alias=AliasChoices("FRONTEND_URL", "FRONTEND_ORIGIN"),
    )
    database_url: str = Field(default="", alias="DATABASE_URL", repr=False)
    jwt_secret_key: str = Field(
        default="",
        validation_alias=AliasChoices("JWT_SECRET", "JWT_SECRET_KEY"),
        repr=False,
    )
    jwt_algorithm: str = Field(default="HS256", alias="JWT_ALGORITHM")
    jwt_access_token_expire_minutes: int = Field(
        default=15, alias="JWT_ACCESS_TOKEN_EXPIRE_MINUTES"
    )
    jwt_refresh_token_expire_days: int = Field(
        default=7, alias="JWT_REFRESH_TOKEN_EXPIRE_DAYS"
    )
    groq_api_key: str = Field(default="", alias="GROQ_API_KEY", repr=False)
    groq_model: str = Field(default="", alias="GROQ_MODEL")
    rate_limit_auth: str = Field(default="10/minute", alias="RATE_LIMIT_AUTH")
    rate_limit_ai: str = Field(default="20/minute", alias="RATE_LIMIT_AI")

    @model_validator(mode="after")
    def validate_settings(self) -> "Settings":
        self.environment = self.environment.strip().lower() or "development"
        self.database_url = self.database_url.strip()
        self.jwt_secret_key = self.jwt_secret_key.strip()
        self.groq_api_key = self.groq_api_key.strip()
        self.groq_model = self.groq_model.strip()
        self.frontend_origin = self.frontend_origin.strip()

        missing: list[str] = []
        if not self.database_url:
            missing.append("DATABASE_URL")
        if not self.jwt_secret_key:
            missing.append("JWT_SECRET")
        if self.environment != "test":
            if not self.groq_api_key:
                missing.append("GROQ_API_KEY")
            if not self.groq_model:
                missing.append("GROQ_MODEL")
            if not self.frontend_origin:
                missing.append("FRONTEND_URL")

        if missing:
            raise ValueError(
                f"Missing required environment variable(s): {', '.join(missing)}"
            )

        if not self.database_url.startswith(
            ("postgres://", "postgresql://", "postgresql+psycopg://", "sqlite://")
        ):
            raise ValueError(
                "DATABASE_URL must be a valid PostgreSQL or SQLite connection URL."
            )

        self.database_url = _normalize_database_url(self.database_url)

        if len(self.jwt_secret_key) < 8:
            raise ValueError(
                "JWT_SECRET environment variable must be at least 8 characters."
            )
        if len(self.jwt_secret_key) < 32 and self.environment != "test":
            logger.warning(
                "JWT_SECRET is shorter than the recommended 32 characters for HS256."
            )

        self.jwt_access_token_expire_minutes = max(
            1, min(1440, self.jwt_access_token_expire_minutes)
        )
        self.jwt_refresh_token_expire_days = max(
            1, min(90, self.jwt_refresh_token_expire_days)
        )
        if not self.frontend_origin:
            self.frontend_origin = "http://localhost:3000"
        if not self.groq_model:
            self.groq_model = "llama-3.3-70b-versatile"

        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached validated Settings loaded from environment variables."""
    return Settings()
