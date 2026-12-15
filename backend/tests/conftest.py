"""Pytest fixtures for isolated backend API and security testing."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Configure isolated test environment before importing app modules.
_TEST_DB_PATH = Path(__file__).resolve().parent / "test_vitalpulse.db"
os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH.as_posix()}"
os.environ["JWT_SECRET"] = "test-only-secret-key-with-more-than-32-characters"
os.environ["FRONTEND_URL"] = "http://localhost:3000"
os.environ["GROQ_API_KEY"] = "test-groq-placeholder-key"
os.environ["GROQ_MODEL"] = "llama-3.3-70b-versatile"
os.environ["RATE_LIMIT_AUTH"] = "50/minute"
os.environ["RATE_LIMIT_AI"] = "50/minute"

from app.core.config import get_settings  # noqa: E402
from app.database.base import Base  # noqa: E402
from app.database.session import get_engine  # noqa: E402
from main import create_app  # noqa: E402


@pytest.fixture(autouse=True)
def clean_database():
    get_settings.cache_clear()
    engine = get_engine()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client() -> TestClient:
    app = create_app()
    with TestClient(app) as test_client:
        yield test_client
