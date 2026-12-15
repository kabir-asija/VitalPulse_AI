"""Health tracker endpoints: daily logs, meal logs, and workout history."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.entities import DailyHealthLog, MealLog, User, WorkoutLog
from app.schemas.tracker import (
    DailyHealthLogResponse,
    DailyHealthLogUpsert,
    MealLogCreate,
    MealLogResponse,
    WorkoutLogCreate,
    WorkoutLogResponse,
)

router = APIRouter(prefix="/tracker", tags=["Health Tracker"])


@router.get("/daily", response_model=list[DailyHealthLogResponse])
def list_daily_logs(
    days: int = Query(default=30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DailyHealthLogResponse]:
    cutoff = date.today() - timedelta(days=days - 1)
    rows = db.scalars(
        select(DailyHealthLog)
        .where(
            DailyHealthLog.user_id == current_user.id,
            DailyHealthLog.log_date >= cutoff,
        )
        .order_by(desc(DailyHealthLog.log_date))
    ).all()
    return [DailyHealthLogResponse.model_validate(r) for r in rows]


@router.put("/daily", response_model=DailyHealthLogResponse)
def upsert_daily_log(
    payload: DailyHealthLogUpsert,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyHealthLogResponse:
    existing = db.scalar(
        select(DailyHealthLog).where(
            DailyHealthLog.user_id == current_user.id,
            DailyHealthLog.log_date == payload.log_date,
        )
    )

    if existing:
        existing.weight_kg = payload.weight_kg
        existing.water_ml = payload.water_ml
        existing.sleep_hours = payload.sleep_hours
        existing.steps = payload.steps
        existing.calories_consumed = payload.calories_consumed
        existing.protein_g = payload.protein_g
        existing.carbs_g = payload.carbs_g
        existing.fat_g = payload.fat_g
        existing.notes = payload.notes
        record = existing
    else:
        record = DailyHealthLog(
            user_id=current_user.id,
            log_date=payload.log_date,
            weight_kg=payload.weight_kg,
            water_ml=payload.water_ml,
            sleep_hours=payload.sleep_hours,
            steps=payload.steps,
            calories_consumed=payload.calories_consumed,
            protein_g=payload.protein_g,
            carbs_g=payload.carbs_g,
            fat_g=payload.fat_g,
            notes=payload.notes,
        )
        db.add(record)

    db.commit()
    db.refresh(record)
    return DailyHealthLogResponse.model_validate(record)


@router.get("/meals", response_model=list[MealLogResponse])
def list_meal_logs(
    days: int = Query(default=30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MealLogResponse]:
    cutoff = date.today() - timedelta(days=days - 1)
    rows = db.scalars(
        select(MealLog)
        .where(
            MealLog.user_id == current_user.id,
            MealLog.meal_date >= cutoff,
        )
        .order_by(desc(MealLog.meal_date), desc(MealLog.created_at))
    ).all()
    return [MealLogResponse.model_validate(r) for r in rows]


@router.post(
    "/meals",
    response_model=MealLogResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_meal_log(
    payload: MealLogCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealLogResponse:
    meal = MealLog(
        user_id=current_user.id,
        meal_date=payload.meal_date,
        slot=payload.slot,
        food_name=payload.food_name,
        serving_size=payload.serving_size,
        calories=payload.calories,
        protein_g=payload.protein_g,
        carbs_g=payload.carbs_g,
        fat_g=payload.fat_g,
        notes=payload.notes,
    )
    db.add(meal)

    if payload.sync_daily_totals:
        daily = db.scalar(
            select(DailyHealthLog).where(
                DailyHealthLog.user_id == current_user.id,
                DailyHealthLog.log_date == payload.meal_date,
            )
        )
        if daily:
            daily.calories_consumed += payload.calories
            daily.protein_g = round(daily.protein_g + payload.protein_g, 1)
            daily.carbs_g = round(daily.carbs_g + payload.carbs_g, 1)
            daily.fat_g = round(daily.fat_g + payload.fat_g, 1)
        else:
            db.add(
                DailyHealthLog(
                    user_id=current_user.id,
                    log_date=payload.meal_date,
                    calories_consumed=payload.calories,
                    protein_g=payload.protein_g,
                    carbs_g=payload.carbs_g,
                    fat_g=payload.fat_g,
                )
            )

    db.commit()
    db.refresh(meal)
    return MealLogResponse.model_validate(meal)


@router.delete("/meals/{meal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meal_log(
    meal_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    row = db.scalar(
        select(MealLog).where(
            MealLog.id == meal_id,
            MealLog.user_id == current_user.id,
        )
    )
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meal entry not found.",
        )

    daily = db.scalar(
        select(DailyHealthLog).where(
            DailyHealthLog.user_id == current_user.id,
            DailyHealthLog.log_date == row.meal_date,
        )
    )
    if daily:
        daily.calories_consumed = max(0, daily.calories_consumed - row.calories)
        daily.protein_g = max(0.0, round(daily.protein_g - row.protein_g, 1))
        daily.carbs_g = max(0.0, round(daily.carbs_g - row.carbs_g, 1))
        daily.fat_g = max(0.0, round(daily.fat_g - row.fat_g, 1))

    db.delete(row)
    db.commit()


@router.get("/workouts", response_model=list[WorkoutLogResponse])
def list_workouts(
    days: int = Query(default=30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[WorkoutLogResponse]:
    cutoff = date.today() - timedelta(days=days - 1)
    rows = db.scalars(
        select(WorkoutLog)
        .where(
            WorkoutLog.user_id == current_user.id,
            WorkoutLog.workout_date >= cutoff,
        )
        .order_by(desc(WorkoutLog.workout_date), desc(WorkoutLog.created_at))
    ).all()
    return [WorkoutLogResponse.model_validate(r) for r in rows]


@router.post(
    "/workouts",
    response_model=WorkoutLogResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_workout_log(
    payload: WorkoutLogCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorkoutLogResponse:
    row = WorkoutLog(
        user_id=current_user.id,
        workout_date=payload.workout_date,
        title=payload.title,
        workout_type=payload.workout_type,
        duration_minutes=payload.duration_minutes,
        calories_burned=payload.calories_burned,
        intensity=payload.intensity,
        notes=payload.notes,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return WorkoutLogResponse.model_validate(row)


@router.delete("/workouts/{workout_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workout_log(
    workout_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    row = db.scalar(
        select(WorkoutLog).where(
            WorkoutLog.id == workout_id,
            WorkoutLog.user_id == current_user.id,
        )
    )
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workout entry not found.",
        )
    db.delete(row)
    db.commit()
