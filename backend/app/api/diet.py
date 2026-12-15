"""AI Diet Planner endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.core.safety import WELLNESS_DISCLAIMER
from app.database.session import get_db
from app.models.entities import SavedMealPlan, User, UserProfile
from app.schemas.ai import (
    DietPlanGenerateRequest,
    GeneratedDietPlanPayload,
    MealRegenerateRequest,
    SavedMealPlanResponse,
)
from app.services.groq_service import (
    generate_diet_plan_with_groq,
    regenerate_meal_slot_with_groq,
)

router = APIRouter(prefix="/diet", tags=["AI Diet Planner"])


def _ai_limit() -> str:
    return get_settings().rate_limit_ai


def _serialize(row: SavedMealPlan) -> SavedMealPlanResponse:
    return SavedMealPlanResponse(
        id=row.id,
        title=row.title,
        plan_scope=row.plan_scope,
        diet_type=row.diet_type,
        target_calories=row.target_calories,
        plan_data=GeneratedDietPlanPayload.model_validate(row.plan_data),
        safety_warnings=row.safety_warnings or [],
        disclaimer=WELLNESS_DISCLAIMER,
        created_at=row.created_at,
    )


@router.get("/plans", response_model=list[SavedMealPlanResponse])
def list_meal_plans(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SavedMealPlanResponse]:
    rows = db.scalars(
        select(SavedMealPlan)
        .where(SavedMealPlan.user_id == current_user.id)
        .order_by(desc(SavedMealPlan.created_at))
        .limit(10)
    ).all()
    return [_serialize(row) for row in rows]


@router.post(
    "/generate",
    response_model=SavedMealPlanResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit(_ai_limit)
def generate_meal_plan(
    request: Request,
    payload: DietPlanGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavedMealPlanResponse:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == current_user.id))
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    plan_payload, safe_calories, diet_type, warnings = generate_diet_plan_with_groq(
        profile, payload
    )

    saved = SavedMealPlan(
        user_id=current_user.id,
        title=plan_payload.title[:160],
        plan_scope=payload.plan_scope,
        diet_type=diet_type,
        target_calories=safe_calories,
        plan_data=plan_payload.model_dump(),
        safety_warnings=warnings,
    )
    db.add(saved)
    db.commit()
    db.refresh(saved)
    return _serialize(saved)


@router.delete("/plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meal_plan(
    plan_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    row = db.scalar(
        select(SavedMealPlan).where(
            SavedMealPlan.id == plan_id,
            SavedMealPlan.user_id == current_user.id,
        )
    )
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meal plan not found.",
        )
    db.delete(row)
    db.commit()


@router.post("/plans/{plan_id}/regenerate-meal", response_model=SavedMealPlanResponse)
@limiter.limit(_ai_limit)
def regenerate_meal_in_plan(
    request: Request,
    plan_id: str,
    payload: MealRegenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavedMealPlanResponse:
    row = db.scalar(
        select(SavedMealPlan).where(
            SavedMealPlan.id == plan_id,
            SavedMealPlan.user_id == current_user.id,
        )
    )
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meal plan not found.",
        )

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == current_user.id))
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    plan_obj = GeneratedDietPlanPayload.model_validate(row.plan_data)
    target_day = next(
        (d for d in plan_obj.days if d.day_label.lower() == payload.day_label.lower()),
        None,
    )
    if not target_day:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Day not found in meal plan.",
        )

    meal_idx = next(
        (i for i, m in enumerate(target_day.meals) if m.slot == payload.slot),
        None,
    )
    if meal_idx is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meal slot not found in selected day.",
        )

    old_meal = target_day.meals[meal_idx]
    replacement = regenerate_meal_slot_with_groq(
        profile=profile,
        diet_type=row.diet_type,
        slot=payload.slot,
        target_calories=old_meal.calories,
        current_meal_name=old_meal.name,
        reason=payload.reason,
    )
    target_day.meals[meal_idx] = replacement
    target_day.total_calories = sum(m.calories for m in target_day.meals)
    target_day.total_protein_g = round(sum(m.protein_g for m in target_day.meals), 1)
    target_day.total_carbs_g = round(sum(m.carbs_g for m in target_day.meals), 1)
    target_day.total_fat_g = round(sum(m.fat_g for m in target_day.meals), 1)

    row.plan_data = plan_obj.model_dump()
    db.commit()
    db.refresh(row)
    return _serialize(row)
