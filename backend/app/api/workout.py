"""AI Workout Planner endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.core.safety import WELLNESS_DISCLAIMER
from app.database.session import get_db
from app.models.entities import SavedWorkoutPlan, User, UserProfile
from app.schemas.ai import (
    GeneratedWorkoutPlanPayload,
    SavedWorkoutPlanResponse,
    WorkoutPlanGenerateRequest,
)
from app.services.groq_service import generate_workout_plan_with_groq

router = APIRouter(prefix="/workout", tags=["AI Workout Planner"])


def _ai_limit() -> str:
    return get_settings().rate_limit_ai


def _serialize(row: SavedWorkoutPlan) -> SavedWorkoutPlanResponse:
    return SavedWorkoutPlanResponse(
        id=row.id,
        title=row.title,
        location=row.location,
        level=row.level,
        days_per_week=row.days_per_week,
        plan_data=GeneratedWorkoutPlanPayload.model_validate(row.plan_data),
        safety_warnings=row.safety_warnings or [],
        disclaimer=WELLNESS_DISCLAIMER,
        created_at=row.created_at,
    )


@router.get("/plans", response_model=list[SavedWorkoutPlanResponse])
def list_workout_plans(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SavedWorkoutPlanResponse]:
    rows = db.scalars(
        select(SavedWorkoutPlan)
        .where(SavedWorkoutPlan.user_id == current_user.id)
        .order_by(desc(SavedWorkoutPlan.created_at))
        .limit(10)
    ).all()
    return [_serialize(row) for row in rows]


@router.post(
    "/generate",
    response_model=SavedWorkoutPlanResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit(_ai_limit)
def generate_workout_plan(
    request: Request,
    payload: WorkoutPlanGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavedWorkoutPlanResponse:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == current_user.id))
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    plan_payload, location, level, warnings = generate_workout_plan_with_groq(
        profile, payload
    )

    saved = SavedWorkoutPlan(
        user_id=current_user.id,
        title=plan_payload.title[:160],
        location=location,
        level=level,
        days_per_week=payload.days_per_week,
        plan_data=plan_payload.model_dump(),
        safety_warnings=warnings,
    )
    db.add(saved)
    db.commit()
    db.refresh(saved)
    return _serialize(saved)


@router.delete("/plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workout_plan(
    plan_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    row = db.scalar(
        select(SavedWorkoutPlan).where(
            SavedWorkoutPlan.id == plan_id,
            SavedWorkoutPlan.user_id == current_user.id,
        )
    )
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workout plan not found.",
        )
    db.delete(row)
    db.commit()
