"""FastAPI application entrypoint with strict security controls."""

from __future__ import annotations

import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.api import (
    account,
    assistant,
    auth,
    dashboard,
    diet,
    habits,
    profile,
    reports,
    tracker,
    workout,
)
from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.database.session import check_database_connection
from app.services.groq_service import check_groq_connectivity

logger = logging.getLogger("vitalpulse.api")


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        docs_url="/docs" if settings.environment != "production" else None,
        redoc_url=None,
    )

    app.state.limiter = limiter
    app.add_middleware(SlowAPIMiddleware)

    allowed_origins = [
        origin.strip()
        for origin in settings.frontend_origin.split(",")
        if origin.strip()
    ]

    # Ensure local development origins are allowed.
    if settings.environment != "production":
        allowed_origins.extend([
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://192.168.1.7:3000",
    ])

    app.add_middleware(
    CORSMiddleware,
    allow_origins=list(set(allowed_origins)),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    )

    @app.exception_handler(RateLimitExceeded)
    async def rate_limit_handler(
        request: Request, exc: RateLimitExceeded
    ) -> JSONResponse:
        return JSONResponse(
            status_code=429,
            content={"detail": "Too many requests. Please wait a moment and try again."},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        # Never expose internal errors, stack traces, or environment values.
        logger.error("Unhandled request error on %s", request.url.path)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected server error occurred."},
        )

    @app.get("/health", tags=["System"])
    def health_check() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/health/db", tags=["System"])
    def database_health_check() -> dict[str, str]:
        if not check_database_connection():
            raise HTTPException(
                status_code=503,
                detail="Database connectivity check failed.",
            )
        return {"status": "ok", "database": "connected"}

    @app.get("/health/groq", tags=["System"])
    def groq_health_check() -> dict[str, str]:
        ok, model_name = check_groq_connectivity()
        if not ok:
            raise HTTPException(
                status_code=503,
                detail="Groq API connectivity check failed.",
            )
        return {"status": "ok", "groq": "connected", "model": model_name}

    # Mount auth routes at /api/auth/* (and keep /api/v1/* for domain modules)
    app.include_router(auth.router, prefix="/api")

    api_prefix = "/api/v1"
    app.include_router(auth.router, prefix=api_prefix)
    app.include_router(profile.router, prefix=api_prefix)
    app.include_router(tracker.router, prefix=api_prefix)
    app.include_router(dashboard.router, prefix=api_prefix)
    app.include_router(diet.router, prefix=api_prefix)
    app.include_router(workout.router, prefix=api_prefix)
    app.include_router(assistant.router, prefix=api_prefix)
    app.include_router(habits.router, prefix=api_prefix)
    app.include_router(reports.router, prefix=api_prefix)
    app.include_router(account.router, prefix=api_prefix)

    return app


app = create_app()
