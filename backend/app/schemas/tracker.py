"""Pydantic schemas for health tracker logs, meal logs, workouts, and analytics."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.utils.sanitize import sanitize_text

WorkoutIntensity = Literal["low", "moderate", "high"]
WorkoutType = Literal["strength", "cardio", "mobility", "yoga", "hiit", "sports", "walk"]
MealSlot = Literal["breakfast", "lunch", "snacks", "dinner"]


class DailyHealthLogUpsert(BaseModel):
    log_date: date
    weight_kg: float | None = Field(default=None, ge=25, le=350)
    water_ml: int = Field(default=0, ge=0, le=15000)
    sleep_hours: float | None = Field(default=None, ge=0, le=24)
    steps: int = Field(default=0, ge=0, le=150000)
    calories_consumed: int = Field(default=0, ge=0, le=15000)
    protein_g: float = Field(default=0, ge=0, le=600)
    carbs_g: float = Field(default=0, ge=0, le=1200)
    fat_g: float = Field(default=0, ge=0, le=500)
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, v: str | None) -> str | None:
        return sanitize_text(v, max_length=500)


class DailyHealthLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    log_date: date
    weight_kg: float | None
    water_ml: int
    sleep_hours: float | None
    steps: int
    calories_consumed: int
    protein_g: float
    carbs_g: float
    fat_g: float
    notes: str | None
    updated_at: datetime


class MealLogCreate(BaseModel):
    meal_date: date
    slot: MealSlot = "lunch"
    food_name: str = Field(..., min_length=2, max_length=160)
    serving_size: str | None = Field(default=None, max_length=120)
    calories: int = Field(..., ge=0, le=5000)
    protein_g: float = Field(default=0, ge=0, le=300)
    carbs_g: float = Field(default=0, ge=0, le=500)
    fat_g: float = Field(default=0, ge=0, le=300)
    notes: str | None = Field(default=None, max_length=500)
    sync_daily_totals: bool = True

    @field_validator("food_name")
    @classmethod
    def clean_food(cls, v: str) -> str:
        cleaned = sanitize_text(v, max_length=160)
        if not cleaned or len(cleaned) < 2:
            raise ValueError("Food name must be at least 2 characters.")
        return cleaned

    @field_validator("serving_size")
    @classmethod
    def clean_serving(cls, v: str | None) -> str | None:
        return sanitize_text(v, max_length=120)

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, v: str | None) -> str | None:
        return sanitize_text(v, max_length=500)


class MealLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    meal_date: date
    slot: str
    food_name: str
    serving_size: str | None
    calories: int
    protein_g: float
    carbs_g: float
    fat_g: float
    notes: str | None
    created_at: datetime


class WorkoutLogCreate(BaseModel):
    workout_date: date
    title: str = Field(..., min_length=2, max_length=140)
    workout_type: WorkoutType = "strength"
    duration_minutes: int = Field(..., ge=1, le=600)
    calories_burned: int = Field(default=0, ge=0, le=5000)
    intensity: WorkoutIntensity = "moderate"
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str) -> str:
        cleaned = sanitize_text(v, max_length=140)
        if not cleaned or len(cleaned) < 2:
            raise ValueError("Workout title must be at least 2 characters.")
        return cleaned

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, v: str | None) -> str | None:
        return sanitize_text(v, max_length=500)


class WorkoutLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workout_date: date
    title: str
    workout_type: str
    duration_minutes: int
    calories_burned: int
    intensity: str
    notes: str | None
    created_at: datetime


class WeeklyTrendPoint(BaseModel):
    date: str
    calories: int
    protein_g: float
    carbs_g: float
    fat_g: float
    water_ml: int
    steps: int
    weight_kg: float | None
    sleep_hours: float | None
    workout_minutes: int


class PeriodStats(BaseModel):
    days: int
    days_logged: int
    avg_calories: int
    avg_protein_g: float
    avg_water_ml: int
    avg_steps: int
    avg_sleep_hours: float | None
    total_workout_minutes: int
    workouts_count: int
    weight_change_kg: float | None


class TodaySummary(BaseModel):
    date: str
    calories_consumed: int
    calorie_target: int
    protein_g: float
    carbs_g: float
    fat_g: float
    water_ml: int
    water_target_ml: int
    steps: int
    steps_target: int
    sleep_hours: float | None
    current_weight_kg: float | None
    target_weight_kg: float | None
    workout_minutes_today: int
    workouts_count_today: int


class DashboardSummaryResponse(BaseModel):
    today: TodaySummary
    range: Literal["7d", "30d"]
    period_stats: PeriodStats
    weekly_trends: list[WeeklyTrendPoint]
    recent_workouts: list[WorkoutLogResponse]
    recent_meals: list[MealLogResponse]
    safety_warnings: list[str]
    disclaimer: str
