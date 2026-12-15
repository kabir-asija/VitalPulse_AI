"""Pydantic schemas for habit tracking, weekly reports, export, and account deletion."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.utils.sanitize import sanitize_text

HabitCategory = Literal[
    "nutrition",
    "hydration",
    "fitness",
    "sleep",
    "mindfulness",
    "wellness",
]


class HabitCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=120)
    category: HabitCategory = "wellness"
    target_per_week: int = Field(default=7, ge=1, le=7)

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str) -> str:
        cleaned = sanitize_text(v, max_length=120)
        if not cleaned or len(cleaned) < 2:
            raise ValueError("Habit title must be at least 2 characters.")
        return cleaned


class HabitToggleRequest(BaseModel):
    completed_date: date | None = None
    completed: bool = True


class HabitResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    category: str
    target_per_week: int
    is_active: bool
    completed_today: bool
    current_streak: int
    completions_this_week: int
    completed_dates_last_30: list[str]
    created_at: datetime


class WeeklyProgressReportResponse(BaseModel):
    period_start: str
    period_end: str
    days_logged: int
    avg_calories: int
    calorie_target: int
    avg_protein_g: float
    avg_carbs_g: float
    avg_fat_g: float
    avg_water_ml: int
    water_target_ml: int
    avg_steps: int
    steps_target: int
    avg_sleep_hours: float | None
    start_weight_kg: float | None
    latest_weight_kg: float | None
    weight_change_kg: float | None
    workouts_completed: int
    total_workout_minutes: int
    meals_logged: int
    active_habits_count: int
    habit_completion_rate_pct: int
    highlights: list[str]
    safety_warnings: list[str]
    disclaimer: str


class AccountDeleteRequest(BaseModel):
    password: str = Field(..., min_length=1, max_length=128)
    confirmation: str = Field(..., min_length=6, max_length=16)

    @field_validator("confirmation")
    @classmethod
    def validate_confirm(cls, v: str) -> str:
        if v.strip().upper() != "DELETE":
            raise ValueError("Please type DELETE to confirm permanent account deletion.")
        return "DELETE"
