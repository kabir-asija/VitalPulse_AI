"""User data export and verified account deletion routes."""

from __future__ import annotations

from datetime import datetime, timezone
import json

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import asc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.security import verify_password
from app.database.session import get_db
from app.models.entities import (
    ChatMessage,
    DailyHealthLog,
    Habit,
    HabitLog,
    MealLog,
    SavedMealPlan,
    SavedWorkoutPlan,
    User,
    UserProfile,
    WorkoutLog,
)
from app.schemas.habits import AccountDeleteRequest

router = APIRouter(prefix="/account", tags=["Account"])


@router.get("/export")
def export_user_data(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Export all user-scoped records as downloadable JSON (excluding credentials)."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == current_user.id))
    daily_logs = db.scalars(
        select(DailyHealthLog)
        .where(DailyHealthLog.user_id == current_user.id)
        .order_by(asc(DailyHealthLog.log_date))
    ).all()
    meal_logs = db.scalars(
        select(MealLog)
        .where(MealLog.user_id == current_user.id)
        .order_by(asc(MealLog.meal_date))
    ).all()
    workout_logs = db.scalars(
        select(WorkoutLog)
        .where(WorkoutLog.user_id == current_user.id)
        .order_by(asc(WorkoutLog.workout_date))
    ).all()
    habits = db.scalars(
        select(Habit).where(Habit.user_id == current_user.id)
    ).all()
    habit_logs = db.scalars(
        select(HabitLog)
        .where(HabitLog.user_id == current_user.id)
        .order_by(asc(HabitLog.completed_date))
    ).all()
    meal_plans = db.scalars(
        select(SavedMealPlan).where(SavedMealPlan.user_id == current_user.id)
    ).all()
    workout_plans = db.scalars(
        select(SavedWorkoutPlan).where(SavedWorkoutPlan.user_id == current_user.id)
    ).all()
    chat_messages = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.user_id == current_user.id)
        .order_by(asc(ChatMessage.created_at))
    ).all()

    payload = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": {
            "id": current_user.id,
            "email": current_user.email,
            "full_name": current_user.full_name,
            "created_at": current_user.created_at.isoformat(),
        },
        "profile": {
            "date_of_birth": profile.date_of_birth.isoformat() if profile and profile.date_of_birth else None,
            "gender": profile.gender if profile else None,
            "height_cm": profile.height_cm if profile else None,
            "current_weight_kg": profile.current_weight_kg if profile else None,
            "target_weight_kg": profile.target_weight_kg if profile else None,
            "fitness_goal": profile.fitness_goal if profile else None,
            "activity_level": profile.activity_level if profile else None,
            "dietary_preference": profile.dietary_preference if profile else None,
            "allergies": profile.allergies if profile else [],
            "health_conditions": profile.health_conditions if profile else [],
            "workout_preference": profile.workout_preference if profile else None,
            "workout_level": profile.workout_level if profile else None,
            "injuries": profile.injuries if profile else [],
            "exercise_limitations": profile.exercise_limitations if profile else None,
            "daily_calorie_target": profile.daily_calorie_target if profile else None,
            "daily_water_target_ml": profile.daily_water_target_ml if profile else None,
            "daily_steps_target": profile.daily_steps_target if profile else None,
        },
        "daily_health_logs": [
            {
                "log_date": r.log_date.isoformat(),
                "weight_kg": r.weight_kg,
                "water_ml": r.water_ml,
                "sleep_hours": r.sleep_hours,
                "steps": r.steps,
                "calories_consumed": r.calories_consumed,
                "protein_g": r.protein_g,
                "carbs_g": r.carbs_g,
                "fat_g": r.fat_g,
                "notes": r.notes,
            }
            for r in daily_logs
        ],
        "meal_logs": [
            {
                "meal_date": m.meal_date.isoformat(),
                "slot": m.slot,
                "food_name": m.food_name,
                "serving_size": m.serving_size,
                "calories": m.calories,
                "protein_g": m.protein_g,
                "carbs_g": m.carbs_g,
                "fat_g": m.fat_g,
                "notes": m.notes,
            }
            for m in meal_logs
        ],
        "workout_logs": [
            {
                "workout_date": w.workout_date.isoformat(),
                "title": w.title,
                "workout_type": w.workout_type,
                "duration_minutes": w.duration_minutes,
                "calories_burned": w.calories_burned,
                "intensity": w.intensity,
                "notes": w.notes,
            }
            for w in workout_logs
        ],
        "habits": [
            {
                "id": h.id,
                "title": h.title,
                "category": h.category,
                "target_per_week": h.target_per_week,
            }
            for h in habits
        ],
        "habit_logs": [
            {
                "habit_id": hl.habit_id,
                "completed_date": hl.completed_date.isoformat(),
                "completed": hl.completed,
            }
            for hl in habit_logs
        ],
        "saved_meal_plans": [
            {
                "title": mp.title,
                "plan_scope": mp.plan_scope,
                "diet_type": mp.diet_type,
                "target_calories": mp.target_calories,
                "plan_data": mp.plan_data,
                "created_at": mp.created_at.isoformat(),
            }
            for mp in meal_plans
        ],
        "saved_workout_plans": [
            {
                "title": wp.title,
                "location": wp.location,
                "level": wp.level,
                "days_per_week": wp.days_per_week,
                "plan_data": wp.plan_data,
                "created_at": wp.created_at.isoformat(),
            }
            for wp in workout_plans
        ],
        "chat_history": [
            {
                "role": c.role,
                "content": c.content,
                "safety_flagged": c.safety_flagged,
                "created_at": c.created_at.isoformat(),
            }
            for c in chat_messages
        ],
    }

    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={
            "Content-Disposition": 'attachment; filename="vitalpulse-export.json"'
        },
    )


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    payload: AccountDeleteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Permanently delete the authenticated user's account and cascading records."""
    if not verify_password(payload.password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Incorrect password. Account deletion cancelled.",
        )
    db.delete(current_user)
    db.commit()
