"""User profile and safety-screened settings routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.safety import (
    WELLNESS_DISCLAIMER,
    calculate_age,
    compute_recommended_calories,
    minimum_safe_calories,
    screen_profile_safety,
)
from app.database.session import get_db
from app.models.entities import User, UserProfile
from app.schemas.profile import ProfileResponse, ProfileUpdateRequest

router = APIRouter(prefix="/profile", tags=["Profile"])


def _get_or_create_profile(db: Session, user_id: str) -> UserProfile:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    if not profile:
        profile = UserProfile(user_id=user_id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def _to_response(profile: UserProfile) -> ProfileResponse:
    recommended, calorie_warnings = compute_recommended_calories(profile)
    safety_warnings = calorie_warnings + screen_profile_safety(profile)
    return ProfileResponse(
        id=profile.id,
        user_id=profile.user_id,
        date_of_birth=profile.date_of_birth,
        age=calculate_age(profile.date_of_birth),
        gender=profile.gender,
        height_cm=profile.height_cm,
        current_weight_kg=profile.current_weight_kg,
        target_weight_kg=profile.target_weight_kg,
        fitness_goal=profile.fitness_goal,
        activity_level=profile.activity_level,
        dietary_preference=profile.dietary_preference,
        allergies=profile.allergies or [],
        health_conditions=profile.health_conditions or [],
        workout_preference=profile.workout_preference,
        workout_level=profile.workout_level,
        injuries=profile.injuries or [],
        exercise_limitations=profile.exercise_limitations,
        daily_calorie_target=profile.daily_calorie_target,
        daily_water_target_ml=profile.daily_water_target_ml,
        daily_steps_target=profile.daily_steps_target,
        recommended_calories=recommended,
        safety_warnings=safety_warnings,
        disclaimer=WELLNESS_DISCLAIMER,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


@router.get("", response_model=ProfileResponse)
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileResponse:
    profile = _get_or_create_profile(db, current_user.id)
    return _to_response(profile)


@router.put("", response_model=ProfileResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileResponse:
    profile = _get_or_create_profile(db, current_user.id)

    profile.date_of_birth = payload.date_of_birth
    profile.gender = payload.gender
    profile.height_cm = payload.height_cm
    profile.current_weight_kg = payload.current_weight_kg
    profile.target_weight_kg = payload.target_weight_kg
    profile.fitness_goal = payload.fitness_goal
    profile.activity_level = payload.activity_level
    profile.dietary_preference = payload.dietary_preference
    profile.allergies = payload.allergies
    profile.health_conditions = payload.health_conditions
    profile.workout_preference = payload.workout_preference
    profile.workout_level = payload.workout_level
    profile.injuries = payload.injuries
    profile.exercise_limitations = payload.exercise_limitations
    profile.daily_water_target_ml = payload.daily_water_target_ml
    profile.daily_steps_target = payload.daily_steps_target

    floor = minimum_safe_calories(payload.gender)
    if payload.recalculate_targets:
        recommended, _ = compute_recommended_calories(profile)
        profile.daily_calorie_target = recommended
    else:
        profile.daily_calorie_target = max(floor, payload.daily_calorie_target)

    db.commit()
    db.refresh(profile)
    return _to_response(profile)
