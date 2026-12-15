"""Dashboard aggregation routes for daily KPIs and weekly/monthly analytics."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.safety import WELLNESS_DISCLAIMER, screen_profile_safety
from app.database.session import get_db
from app.models.entities import DailyHealthLog, MealLog, User, UserProfile, WorkoutLog
from app.schemas.tracker import (
    DashboardSummaryResponse,
    MealLogResponse,
    PeriodStats,
    TodaySummary,
    WeeklyTrendPoint,
    WorkoutLogResponse,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary(
    period: Literal["7d", "30d"] = Query(default="7d", alias="range"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardSummaryResponse:
    today = date.today()
    num_days = 30 if period == "30d" else 7
    start_date = today - timedelta(days=num_days - 1)

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == current_user.id))
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    daily_rows = db.scalars(
        select(DailyHealthLog).where(
            DailyHealthLog.user_id == current_user.id,
            DailyHealthLog.log_date >= start_date,
        )
    ).all()
    daily_by_date = {row.log_date: row for row in daily_rows}

    workout_rows = db.scalars(
        select(WorkoutLog)
        .where(
            WorkoutLog.user_id == current_user.id,
            WorkoutLog.workout_date >= start_date,
        )
        .order_by(desc(WorkoutLog.workout_date), desc(WorkoutLog.created_at))
    ).all()

    meal_rows = db.scalars(
        select(MealLog)
        .where(
            MealLog.user_id == current_user.id,
            MealLog.meal_date >= start_date,
        )
        .order_by(desc(MealLog.meal_date), desc(MealLog.created_at))
    ).all()

    workout_minutes_by_date: dict[date, int] = {}
    workouts_count_today = 0
    total_workout_minutes = 0
    for w in workout_rows:
        workout_minutes_by_date[w.workout_date] = (
            workout_minutes_by_date.get(w.workout_date, 0) + w.duration_minutes
        )
        total_workout_minutes += w.duration_minutes
        if w.workout_date == today:
            workouts_count_today += 1

    latest_weight_row = db.scalar(
        select(DailyHealthLog)
        .where(
            DailyHealthLog.user_id == current_user.id,
            DailyHealthLog.weight_kg.is_not(None),
        )
        .order_by(desc(DailyHealthLog.log_date))
    )

    today_log = daily_by_date.get(today)
    current_weight = (
        today_log.weight_kg
        if (today_log and today_log.weight_kg is not None)
        else (latest_weight_row.weight_kg if latest_weight_row else profile.current_weight_kg)
    )

    weekly_trends: list[WeeklyTrendPoint] = []
    weights_in_period: list[float] = []
    sleep_values: list[float] = []

    for offset in range(num_days):
        day = start_date + timedelta(days=offset)
        log = daily_by_date.get(day)
        if log:
            if log.weight_kg is not None:
                weights_in_period.append(log.weight_kg)
            if log.sleep_hours is not None:
                sleep_values.append(log.sleep_hours)
        weekly_trends.append(
            WeeklyTrendPoint(
                date=day.isoformat(),
                calories=log.calories_consumed if log else 0,
                protein_g=log.protein_g if log else 0.0,
                carbs_g=log.carbs_g if log else 0.0,
                fat_g=log.fat_g if log else 0.0,
                water_ml=log.water_ml if log else 0,
                steps=log.steps if log else 0,
                weight_kg=log.weight_kg if log else None,
                sleep_hours=log.sleep_hours if log else None,
                workout_minutes=workout_minutes_by_date.get(day, 0),
            )
        )

    days_logged = len(daily_rows)
    divisor = max(1, days_logged)
    period_stats = PeriodStats(
        days=num_days,
        days_logged=days_logged,
        avg_calories=round(sum(r.calories_consumed for r in daily_rows) / divisor) if days_logged else 0,
        avg_protein_g=round(sum(r.protein_g for r in daily_rows) / divisor, 1) if days_logged else 0.0,
        avg_water_ml=round(sum(r.water_ml for r in daily_rows) / divisor) if days_logged else 0,
        avg_steps=round(sum(r.steps for r in daily_rows) / divisor) if days_logged else 0,
        avg_sleep_hours=round(sum(sleep_values) / len(sleep_values), 1) if sleep_values else None,
        total_workout_minutes=total_workout_minutes,
        workouts_count=len(workout_rows),
        weight_change_kg=(
            round(weights_in_period[-1] - weights_in_period[0], 2)
            if len(weights_in_period) >= 2
            else None
        ),
    )

    today_summary = TodaySummary(
        date=today.isoformat(),
        calories_consumed=today_log.calories_consumed if today_log else 0,
        calorie_target=profile.daily_calorie_target,
        protein_g=today_log.protein_g if today_log else 0.0,
        carbs_g=today_log.carbs_g if today_log else 0.0,
        fat_g=today_log.fat_g if today_log else 0.0,
        water_ml=today_log.water_ml if today_log else 0,
        water_target_ml=profile.daily_water_target_ml,
        steps=today_log.steps if today_log else 0,
        steps_target=profile.daily_steps_target,
        sleep_hours=today_log.sleep_hours if today_log else None,
        current_weight_kg=current_weight,
        target_weight_kg=profile.target_weight_kg,
        workout_minutes_today=workout_minutes_by_date.get(today, 0),
        workouts_count_today=workouts_count_today,
    )

    recent_workouts = [WorkoutLogResponse.model_validate(w) for w in workout_rows[:5]]
    recent_meals = [MealLogResponse.model_validate(m) for m in meal_rows[:5]]

    return DashboardSummaryResponse(
        today=today_summary,
        range=period,
        period_stats=period_stats,
        weekly_trends=weekly_trends,
        recent_workouts=recent_workouts,
        recent_meals=recent_meals,
        safety_warnings=screen_profile_safety(profile),
        disclaimer=WELLNESS_DISCLAIMER,
    )
