"""Habit tracking CRUD and streak routes."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.entities import Habit, HabitLog, User
from app.schemas.habits import HabitCreateRequest, HabitResponse, HabitToggleRequest

router = APIRouter(prefix="/habits", tags=["Habits"])


def _serialize_habit(habit: Habit, logs: list[HabitLog]) -> HabitResponse:
    today = date.today()
    week_start = today - timedelta(days=6)
    completed_dates = {
        log.completed_date
        for log in logs
        if log.completed and log.completed_date >= today - timedelta(days=29)
    }

    streak = 0
    cursor = today if today in completed_dates else (today - timedelta(days=1))
    while cursor in completed_dates:
        streak += 1
        cursor -= timedelta(days=1)

    completions_week = sum(1 for d in completed_dates if d >= week_start)
    return HabitResponse(
        id=habit.id,
        title=habit.title,
        category=habit.category,
        target_per_week=habit.target_per_week,
        is_active=habit.is_active,
        completed_today=today in completed_dates,
        current_streak=streak,
        completions_this_week=completions_week,
        completed_dates_last_30=sorted(d.isoformat() for d in completed_dates),
        created_at=habit.created_at,
    )


@router.get("", response_model=list[HabitResponse])
def list_habits(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[HabitResponse]:
    habits = db.scalars(
        select(Habit)
        .where(Habit.user_id == current_user.id, Habit.is_active.is_(True))
        .order_by(desc(Habit.created_at))
    ).all()
    if not habits:
        return []

    cutoff = date.today() - timedelta(days=30)
    logs = db.scalars(
        select(HabitLog).where(
            HabitLog.user_id == current_user.id,
            HabitLog.completed_date >= cutoff,
        )
    ).all()
    logs_by_habit: dict[str, list[HabitLog]] = {}
    for log in logs:
        logs_by_habit.setdefault(log.habit_id, []).append(log)

    return [_serialize_habit(h, logs_by_habit.get(h.id, [])) for h in habits]


@router.post("", response_model=HabitResponse, status_code=status.HTTP_201_CREATED)
def create_habit(
    payload: HabitCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HabitResponse:
    habit = Habit(
        user_id=current_user.id,
        title=payload.title,
        category=payload.category,
        target_per_week=payload.target_per_week,
    )
    db.add(habit)
    db.commit()
    db.refresh(habit)
    return _serialize_habit(habit, [])


@router.post("/{habit_id}/toggle", response_model=HabitResponse)
def toggle_habit_completion(
    habit_id: str,
    payload: HabitToggleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HabitResponse:
    habit = db.scalar(
        select(Habit).where(
            Habit.id == habit_id,
            Habit.user_id == current_user.id,
        )
    )
    if not habit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Habit not found.",
        )

    target_date = payload.completed_date or date.today()
    existing = db.scalar(
        select(HabitLog).where(
            HabitLog.habit_id == habit.id,
            HabitLog.user_id == current_user.id,
            HabitLog.completed_date == target_date,
        )
    )
    if existing:
        existing.completed = payload.completed
    else:
        db.add(
            HabitLog(
                habit_id=habit.id,
                user_id=current_user.id,
                completed_date=target_date,
                completed=payload.completed,
            )
        )
    db.commit()

    cutoff = date.today() - timedelta(days=30)
    logs = db.scalars(
        select(HabitLog).where(
            HabitLog.habit_id == habit.id,
            HabitLog.user_id == current_user.id,
            HabitLog.completed_date >= cutoff,
        )
    ).all()
    return _serialize_habit(habit, list(logs))


@router.delete("/{habit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_habit(
    habit_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    habit = db.scalar(
        select(Habit).where(
            Habit.id == habit_id,
            Habit.user_id == current_user.id,
        )
    )
    if not habit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Habit not found.",
        )
    db.delete(habit)
    db.commit()
