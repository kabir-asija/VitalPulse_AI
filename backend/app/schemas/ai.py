"""Pydantic schemas for AI Diet Planner, AI Workout Planner, and AI Assistant."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.utils.sanitize import sanitize_text

DietScope = Literal["daily", "weekly"]
DietType = Literal[
    "indian_vegetarian",
    "indian_non_vegetarian",
    "eggetarian",
    "vegan",
    "jain_vegetarian",
]
WorkoutLocation = Literal["home", "gym", "hybrid"]
WorkoutLevel = Literal["beginner", "intermediate", "advanced"]


class MealSubstitution(BaseModel):
    alternative_name: str
    reason: str
    serving_size: str


class MealEntry(BaseModel):
    slot: Literal["breakfast", "lunch", "snacks", "dinner"]
    name: str
    serving_size: str
    calories: int = Field(ge=50, le=2500)
    protein_g: float = Field(ge=0, le=200)
    carbs_g: float = Field(ge=0, le=350)
    fat_g: float = Field(ge=0, le=150)
    ingredients: list[str] = Field(default_factory=list)
    recipe_steps: list[str] = Field(default_factory=list)
    substitutions: list[MealSubstitution] = Field(default_factory=list)


class DayMealPlan(BaseModel):
    day_label: str
    total_calories: int
    total_protein_g: float
    total_carbs_g: float
    total_fat_g: float
    meals: list[MealEntry]


class GroceryCategory(BaseModel):
    category: str
    items: list[str]


class GeneratedDietPlanPayload(BaseModel):
    title: str
    summary: str
    days: list[DayMealPlan]
    grocery_list: list[GroceryCategory]
    calculation_note: str = (
        "Nutritional values are AI-generated estimates, not clinically verified."
    )


class DietPlanGenerateRequest(BaseModel):
    plan_scope: DietScope = "daily"
    diet_type: DietType | None = None
    target_calories: int | None = Field(default=None, ge=1200, le=4500)
    cuisine_notes: str | None = Field(default=None, max_length=300)

    @field_validator("cuisine_notes")
    @classmethod
    def clean_notes(cls, v: str | None) -> str | None:
        return sanitize_text(v, max_length=300)


class MealRegenerateRequest(BaseModel):
    day_label: str = Field(..., min_length=1, max_length=40)
    slot: Literal["breakfast", "lunch", "snacks", "dinner"]
    reason: str | None = Field(default=None, max_length=200)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, v: str | None) -> str | None:
        return sanitize_text(v, max_length=200)


class SavedMealPlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    plan_scope: str
    diet_type: str
    target_calories: int
    plan_data: GeneratedDietPlanPayload
    safety_warnings: list[str]
    disclaimer: str
    created_at: datetime


class ExerciseEntry(BaseModel):
    name: str
    sets: int = Field(ge=1, le=10)
    reps: str
    rest_seconds: int = Field(ge=15, le=300)
    description: str
    alternatives: list[str] = Field(default_factory=list)


class WorkoutDayPlan(BaseModel):
    day_label: str
    is_rest_day: bool = False
    focus: str
    warmup: str
    exercises: list[ExerciseEntry] = Field(default_factory=list)
    cooldown: str
    safety_notes: str | None = None


class GeneratedWorkoutPlanPayload(BaseModel):
    title: str
    summary: str
    schedule: list[WorkoutDayPlan]


class WorkoutPlanGenerateRequest(BaseModel):
    location: WorkoutLocation | None = None
    level: WorkoutLevel | None = None
    days_per_week: int = Field(default=4, ge=2, le=7)
    focus_notes: str | None = Field(default=None, max_length=300)

    @field_validator("focus_notes")
    @classmethod
    def clean_notes(cls, v: str | None) -> str | None:
        return sanitize_text(v, max_length=300)


class SavedWorkoutPlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    location: str
    level: str
    days_per_week: int
    plan_data: GeneratedWorkoutPlanPayload
    safety_warnings: list[str]
    disclaimer: str
    created_at: datetime


class AssistantChatRequest(BaseModel):
    message: str = Field(..., min_length=2, max_length=1500)
    include_profile_context: bool = True

    @field_validator("message")
    @classmethod
    def clean_msg(cls, v: str) -> str:
        cleaned = sanitize_text(v, max_length=1500)
        if not cleaned or len(cleaned) < 2:
            raise ValueError("Message must contain at least 2 characters.")
        return cleaned


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    role: str
    content: str
    safety_flagged: bool
    created_at: datetime


class AssistantChatResponse(BaseModel):
    user_message: ChatMessageResponse
    assistant_message: ChatMessageResponse
    disclaimer: str
