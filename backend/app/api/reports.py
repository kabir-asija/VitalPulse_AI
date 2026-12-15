"""Weekly progress report aggregation from persistent Neon user records."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import asc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.safety import WELLNESS_DISCLAIMER, screen_profile_safety
from app.database.session import get_db
from app.models.entities import (
    DailyHealthLog,
    Habit,
    HabitLog,
    MealLog,
    User,
    UserProfile,
    WorkoutLog,
)
from app.schemas.habits import WeeklyProgressReportResponse

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/weekly", response_model=WeeklyProgressReportResponse)
def get_weekly_report(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WeeklyProgressReportResponse:
    today = date.today()
    start_date = today - timedelta(days=6)

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == current_user.id))
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    daily_rows = db.scalars(
        select(DailyHealthLog)
        .where(
            DailyHealthLog.user_id == current_user.id,
            DailyHealthLog.log_date >= start_date,
        )
        .order_by(asc(DailyHealthLog.log_date))
    ).all()

    workouts = db.scalars(
        select(WorkoutLog).where(
            WorkoutLog.user_id == current_user.id,
            WorkoutLog.workout_date >= start_date,
        )
    ).all()

    meals = db.scalars(
        select(MealLog).where(
            MealLog.user_id == current_user.id,
            MealLog.meal_date >= start_date,
        )
    ).all()

    habits = db.scalars(
        select(Habit).where(Habit.user_id == current_user.id, Habit.is_active.is_(True))
    ).all()

    habit_logs = db.scalars(
        select(HabitLog).where(
            HabitLog.user_id == current_user.id,
            HabitLog.completed_date >= start_date,
            HabitLog.completed.is_(True),
        )
    ).all()

    days_logged = len(daily_rows)
    div = max(1, days_logged)

    avg_calories = round(sum(r.calories_consumed for r in daily_rows) / div) if days_logged else 0
    avg_protein = round(sum(r.protein_g for r in daily_rows) / div, 1) if days_logged else 0.0
    avg_carbs = round(sum(r.carbs_g for r in daily_rows) / div, 1) if days_logged else 0.0
    avg_fat = round(sum(r.fat_g for r in daily_rows) / div, 1) if days_logged else 0.0
    avg_water = round(sum(r.water_ml for r in daily_rows) / div) if days_logged else 0
    avg_steps = round(sum(r.steps for r in daily_rows) / div) if days_logged else 0

    sleep_vals = [r.sleep_hours for r in daily_rows if r.sleep_hours is not None]
    avg_sleep = round(sum(sleep_vals) / len(sleep_vals), 1) if sleep_vals else None

    weights = [r.weight_kg for r in daily_rows if r.weight_kg is not None]
    start_w = weights[0] if weights else None
    latest_w = weights[-1] if weights else None
    weight_delta = round(latest_w - start_w, 2) if len(weights) >= 2 and start_w is not None and latest_w is not None else None

    total_workout_mins = sum(w.duration_minutes for w in workouts)
    expected_habit_checks = sum(h.target_per_week for h in habits)
    habit_rate = (
        min(100, round((len(habit_logs) / expected_habit_checks) * 100))
        if expected_habit_checks > 0
        else 0
    )

    highlights: list[str] = []
    if days_logged > 0:
        highlights.append(f"Logged daily wellness check-ins on {days_logged} of the last 7 days.")
        hydration_days = sum(1 for r in daily_rows if r.water_ml >= profile.daily_water_target_ml)
        highlights.append(
            f"Reached daily water target ({profile.daily_water_target_ml} ml) on {hydration_days} day(s)."
        )
    else:
        highlights.append("No daily health logs recorded in the last 7 days yet.")

    if workouts:
        highlights.append(
            f"Completed {len(workouts)} workout(s) totaling {total_workout_mins} active minutes."
        )
    if habits:
        highlights.append(
            f"Habit consistency: {habit_rate}% across {len(habits)} active habit(s)."
        )

    return WeeklyProgressReportResponse(
        period_start=start_date.isoformat(),
        period_end=today.isoformat(),
        days_logged=days_logged,
        avg_calories=avg_calories,
        calorie_target=profile.daily_calorie_target,
        avg_protein_g=avg_protein,
        avg_carbs_g=avg_carbs,
        avg_fat_g=avg_fat,
        avg_water_ml=avg_water,
        water_target_ml=profile.daily_water_target_ml,
        avg_steps=avg_steps,
        steps_target=profile.daily_steps_target,
        avg_sleep_hours=avg_sleep,
        start_weight_kg=start_w,
        latest_weight_kg=latest_w,
        weight_change_kg=weight_delta,
        workouts_completed=len(workouts),
        total_workout_minutes=total_workout_mins,
        meals_logged=len(meals),
        active_habits_count=len(habits),
        habit_completion_rate_pct=habit_rate,
        highlights=highlights,
        safety_warnings=screen_profile_safety(profile),
        disclaimer=WELLNESS_DISCLAIMER,
    )
