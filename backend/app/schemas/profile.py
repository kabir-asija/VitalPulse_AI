"""Pydantic schemas for user wellness profile and settings."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.utils.sanitize import sanitize_tag_list, sanitize_text

FitnessGoal = Literal[
    "fat_loss",
    "muscle_gain",
    "maintenance",
    "endurance",
    "general_fitness",
]
ActivityLevel = Literal[
    "sedentary",
    "light",
    "moderate",
    "active",
    "very_active",
]
DietaryPreference = Literal[
    "indian_vegetarian",
    "indian_non_vegetarian",
    "eggetarian",
    "vegan",
    "jain_vegetarian",
]
WorkoutPreference = Literal["home", "gym", "hybrid"]
WorkoutLevel = Literal["beginner", "intermediate", "advanced"]
GenderOption = Literal["male", "female", "other", "prefer_not_to_say"]


class ProfileUpdateRequest(BaseModel):
    date_of_birth: date | None = None
    gender: GenderOption | None = None
    height_cm: float | None = Field(default=None, ge=90, le=250)
    current_weight_kg: float | None = Field(default=None, ge=25, le=350)
    target_weight_kg: float | None = Field(default=None, ge=25, le=350)
    fitness_goal: FitnessGoal = "general_fitness"
    activity_level: ActivityLevel = "moderate"
    dietary_preference: DietaryPreference = "indian_vegetarian"
    allergies: list[str] = Field(default_factory=list, max_length=20)
    health_conditions: list[str] = Field(default_factory=list, max_length=20)
    workout_preference: WorkoutPreference = "home"
    workout_level: WorkoutLevel = "beginner"
    injuries: list[str] = Field(default_factory=list, max_length=20)
    exercise_limitations: str | None = Field(default=None, max_length=500)
    daily_calorie_target: int = Field(default=2000, ge=1200, le=5000)
    daily_water_target_ml: int = Field(default=2500, ge=500, le=8000)
    daily_steps_target: int = Field(default=8000, ge=1000, le=40000)
    recalculate_targets: bool = False

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob(cls, v: date | None) -> date | None:
        if v is None:
            return None
        today = date.today()
        age = today.year - v.year - ((today.month, today.day) < (v.month, v.day))
        if age < 13 or age > 110:
            raise ValueError("Date of birth must correspond to an age between 13 and 110.")
        return v

    @field_validator("allergies", "health_conditions", "injuries", mode="before")
    @classmethod
    def clean_lists(cls, v: list[str] | None) -> list[str]:
        return sanitize_tag_list(v)

    @field_validator("exercise_limitations")
    @classmethod
    def clean_limitations(cls, v: str | None) -> str | None:
        return sanitize_text(v, max_length=500)


class ProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    date_of_birth: date | None
    age: int | None
    gender: str | None
    height_cm: float | None
    current_weight_kg: float | None
    target_weight_kg: float | None
    fitness_goal: str
    activity_level: str
    dietary_preference: str
    allergies: list[str]
    health_conditions: list[str]
    workout_preference: str
    workout_level: str
    injuries: list[str]
    exercise_limitations: str | None
    daily_calorie_target: int
    daily_water_target_ml: int
    daily_steps_target: int
    recommended_calories: int
    safety_warnings: list[str]
    disclaimer: str
    created_at: datetime
    updated_at: datetime
