"""Server-side Groq integration for AI Diet, Workout, and Assistant modules."""

from __future__ import annotations

import json
import re
from typing import Any

from fastapi import HTTPException, status
from groq import Groq, GroqError

from app.core.config import get_settings
from app.core.safety import (
    WELLNESS_DISCLAIMER,
    calculate_age,
    compute_recommended_calories,
    flag_unsafe_exercises,
    minimum_safe_calories,
    screen_profile_safety,
)
from app.models.entities import ChatMessage, UserProfile
from app.schemas.ai import (
    DietPlanGenerateRequest,
    GeneratedDietPlanPayload,
    GeneratedWorkoutPlanPayload,
    MealEntry,
    WorkoutPlanGenerateRequest,
)

_MEDICAL_RISK_TERMS = (
    "diagnose",
    "diagnosis",
    "prescribe",
    "prescription",
    "medication",
    "medicine",
    "dosage",
    "insulin",
    "chest pain",
    "shortness of breath",
    "fainting",
    "bleeding",
    "fracture",
    "concussion",
    "starve",
    "500 calories",
    "800 calories",
)

_JSON_BLOCK_RE = re.compile(r"```(?:json)?\s*(\{.*\})\s*```", re.DOTALL)


def get_groq_client() -> tuple[Groq, str]:
    settings = get_settings()
    if not settings.groq_api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI planning service is not configured yet. Please set GROQ_API_KEY on the backend.",
        )
    return Groq(api_key=settings.groq_api_key, timeout=45.0), settings.groq_model


_get_groq_client = get_groq_client


def check_groq_connectivity() -> tuple[bool, str]:
    """Verify Groq API connectivity without exposing credentials."""
    settings = get_settings()
    if not settings.groq_api_key:
        return False, settings.groq_model
    try:
        client = Groq(api_key=settings.groq_api_key, timeout=15.0)
        client.models.list()
        return True, settings.groq_model
    except GroqError:
        return False, settings.groq_model
    except Exception:
        return False, settings.groq_model


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    text = raw_text.strip()
    match = _JSON_BLOCK_RE.search(text)
    if match:
        text = match.group(1).strip()
    return json.loads(text)


def _format_profile_context(profile: UserProfile) -> str:
    age = calculate_age(profile.date_of_birth)
    return (
        f"Age: {age or 'unspecified'}, Gender: {profile.gender or 'unspecified'}, "
        f"Height_cm: {profile.height_cm or 'unspecified'}, Weight_kg: {profile.current_weight_kg or 'unspecified'}, "
        f"Goal: {profile.fitness_goal}, Activity: {profile.activity_level}, "
        f"Diet: {profile.dietary_preference}, Allergies: {profile.allergies or ['none']}, "
        f"Health conditions: {profile.health_conditions or ['none']}, "
        f"Workout location: {profile.workout_preference}, Workout level: {profile.workout_level}, "
        f"Injuries: {profile.injuries or ['none']}, "
        f"Exercise limitations: {profile.exercise_limitations or 'none'}, "
        f"Daily calorie target: {profile.daily_calorie_target} kcal."
    )


def generate_diet_plan_with_groq(
    profile: UserProfile,
    req: DietPlanGenerateRequest,
) -> tuple[GeneratedDietPlanPayload, int, str, list[str]]:
    client, model = _get_groq_client()

    diet_type = req.diet_type or profile.dietary_preference
    floor = minimum_safe_calories(profile.gender)
    recommended, cal_warnings = compute_recommended_calories(profile)
    requested_calories = req.target_calories or profile.daily_calorie_target or recommended
    safe_calories = max(floor, requested_calories)

    warnings = list(cal_warnings) + screen_profile_safety(profile)
    if req.target_calories and req.target_calories < floor:
        warnings.append(
            f"Requested calorie target adjusted to safe minimum ({floor} kcal/day)."
        )

    day_count_instruction = (
        "Generate 1 full day ('Day 1') with breakfast, lunch, snacks, and dinner."
        if req.plan_scope == "daily"
        else "Generate a 7-day weekly plan ('Day 1' through 'Day 7'), each day containing breakfast, lunch, snacks, and dinner."
    )

    system_prompt = (
        "You are a careful nutrition and Indian meal-planning assistant for general wellness. "
        "You NEVER diagnose conditions, prescribe medical diets, or recommend extreme calorie deficits. "
        "Strictly exclude all user allergies. Respond ONLY with valid JSON matching the requested schema."
    )

    user_prompt = f"""
Create a personalized {req.plan_scope} Indian meal plan ({diet_type}) targeting roughly {safe_calories} kcal/day.
{day_count_instruction}
User context: {_format_profile_context(profile)}
Additional notes: {req.cuisine_notes or "Balanced regional Indian home-cooked meals."}

Required JSON structure:
{{
  "title": "Short plan title",
  "summary": "Brief overview of macro balance and Indian food approach",
  "days": [
    {{
      "day_label": "Day 1",
      "total_calories": {safe_calories},
      "total_protein_g": 110,
      "total_carbs_g": 210,
      "total_fat_g": 60,
      "meals": [
        {{
          "slot": "breakfast",
          "name": "Meal name",
          "serving_size": "e.g., 2 moong dal chillas + 100g curd",
          "calories": 420,
          "protein_g": 24,
          "carbs_g": 52,
          "fat_g": 12,
          "ingredients": ["ingredient 1", "ingredient 2"],
          "recipe_steps": ["Step 1", "Step 2"],
          "substitutions": [
            {{"alternative_name": "Swap option", "reason": "Allergy/taste swap", "serving_size": "1 bowl"}}
          ]
        }}
      ]
    }}
  ],
  "grocery_list": [
    {{"category": "Produce & Herbs", "items": ["Spinach", "Tomatoes"]}},
    {{"category": "Grains, Lentils & Proteins", "items": ["Moong dal", "Paneer"]}}
  ],
  "calculation_note": "Nutritional values are AI-generated estimates, not clinically verified."
}}
Ensure every day includes all four slots: "breakfast", "lunch", "snacks", "dinner".
"""

    try:
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.4,
            response_format={"type": "json_object"},
        )
        raw_content = completion.choices[0].message.content or "{}"
        parsed = _extract_json_object(raw_content)
        validated = GeneratedDietPlanPayload.model_validate(parsed)
    except GroqError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach the AI nutrition generator right now. Please try again shortly.",
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI service returned an unexpected format. Please try generating again.",
        ) from None

    return validated, safe_calories, diet_type, warnings


def regenerate_meal_slot_with_groq(
    profile: UserProfile,
    diet_type: str,
    slot: str,
    target_calories: int,
    current_meal_name: str,
    reason: str | None = None,
) -> MealEntry:
    """Generate a single replacement Indian meal matching slot budget and allergies."""
    client, model = _get_groq_client()

    system_prompt = (
        "You are an Indian nutrition and meal-planning assistant for general wellness. "
        "Strictly exclude all user allergies and match the dietary preference. "
        "Respond ONLY with valid JSON for a single meal."
    )

    user_prompt = f"""
Replace '{current_meal_name}' for the '{slot}' slot in a {diet_type} Indian meal plan.
Target calories for this meal: roughly {target_calories} kcal.
User context: {_format_profile_context(profile)}
User swap reason: {reason or "Provide a fresh, distinct Indian alternative with similar nutrition."}

Respond with JSON matching:
{{
  "slot": "{slot}",
  "name": "New Indian meal name",
  "serving_size": "e.g., 1 bowl + 2 rotis",
  "calories": {target_calories},
  "protein_g": 22,
  "carbs_g": 45,
  "fat_g": 12,
  "ingredients": ["ingredient 1", "ingredient 2"],
  "recipe_steps": ["Step 1", "Step 2"],
  "substitutions": [
    {{"alternative_name": "Quick swap", "reason": "Alternative option", "serving_size": "1 bowl"}}
  ]
}}
"""

    try:
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.5,
            response_format={"type": "json_object"},
        )
        raw_content = completion.choices[0].message.content or "{}"
        parsed = _extract_json_object(raw_content)
        parsed["slot"] = slot
        return MealEntry.model_validate(parsed)
    except GroqError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach the AI meal swap service right now.",
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI service returned an unexpected format for meal swap.",
        ) from None


def generate_workout_plan_with_groq(
    profile: UserProfile,
    req: WorkoutPlanGenerateRequest,
) -> tuple[GeneratedWorkoutPlanPayload, str, str, list[str]]:
    client, model = _get_groq_client()

    location = req.location or profile.workout_preference
    level = req.level or profile.workout_level
    warnings = screen_profile_safety(profile)

    system_prompt = (
        "You are a certified-style strength and conditioning planner for general wellness. "
        "You NEVER diagnose injuries or prescribe physical therapy. "
        "Adapt exercises around user injuries and limitations, include explicit rest days, "
        "and provide safe alternatives for every exercise. Respond ONLY with valid JSON."
    )

    user_prompt = f"""
Create a 7-day weekly workout schedule with {req.days_per_week} training days and {7 - req.days_per_week} rest/active-recovery days.
Location: {location}
Experience level: {level}
User context: {_format_profile_context(profile)}
Focus notes: {req.focus_notes or "Balanced strength, mobility, and cardiovascular health."}

Required JSON structure:
{{
  "title": "Short workout program title",
  "summary": "Brief overview of weekly split and progression",
  "schedule": [
    {{
      "day_label": "Monday",
      "is_rest_day": false,
      "focus": "Upper Body & Core",
      "warmup": "5 min brisk walk + dynamic shoulder/thoracic mobility",
      "exercises": [
        {{
          "name": "Incline Push-ups",
          "sets": 3,
          "reps": "10-12",
          "rest_seconds": 60,
          "description": "Controlled tempo, brace core, lower chest to bench.",
          "alternatives": ["Wall Push-ups", "Dumbbell Floor Press"]
        }}
      ],
      "cooldown": "5 min stretching and deep breathing",
      "safety_notes": "Maintain neutral spine and stop on joint discomfort."
    }}
  ]
}}
Return 7 items in "schedule" covering the full week, with rest days having "is_rest_day": true and an empty "exercises" list.
"""

    try:
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.4,
            response_format={"type": "json_object"},
        )
        raw_content = completion.choices[0].message.content or "{}"
        parsed = _extract_json_object(raw_content)
        validated = GeneratedWorkoutPlanPayload.model_validate(parsed)
    except GroqError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach the AI workout generator right now. Please try again shortly.",
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI service returned an unexpected format. Please try generating again.",
        ) from None

    exercise_names = [
        ex.name
        for day in validated.schedule
        for ex in day.exercises
    ]
    warnings.extend(flag_unsafe_exercises(exercise_names, profile.injuries or []))

    return validated, location, level, warnings


def chat_with_groq_assistant(
    profile: UserProfile,
    history: list[ChatMessage],
    user_message: str,
    include_profile_context: bool = True,
) -> tuple[str, bool]:
    client, model = _get_groq_client()

    lowered = user_message.lower()
    safety_flagged = any(term in lowered for term in _MEDICAL_RISK_TERMS)

    context_block = (
        f"User wellness profile: {_format_profile_context(profile)}"
        if include_profile_context
        else "User chose not to attach saved profile biometrics for this message."
    )

    system_prompt = (
        "You are VitalPulse AI, a supportive general nutrition and fitness assistant. "
        "Rules you MUST follow:\n"
        "1. Never diagnose diseases, interpret lab tests, or prescribe medications or treatments.\n"
        "2. Never recommend extreme calorie-deficit or starvation diets.\n"
        "3. Respect the user's allergies, dietary preference, health conditions, and injuries.\n"
        "4. Remind the user that nutrition numbers are estimates, and advise consulting a physician, "
        "registered dietitian, or physiotherapist when medical symptoms, pain, or clinical conditions are mentioned.\n"
        f"\n{context_block}"
    )

    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for item in history[-10:]:
        messages.append({"role": item.role, "content": item.content})
    messages.append({"role": "user", "content": user_message})

    try:
        completion = client.chat.completions.create(
            model=model,
            messages=messages,
            temperature=0.5,
            max_tokens=900,
        )
        reply = (completion.choices[0].message.content or "").strip()
    except GroqError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI assistant is temporarily unavailable. Please try again in a moment.",
        ) from None

    if not reply:
        reply = (
            "I could not generate a response right now. Please try rephrasing your question."
        )

    if safety_flagged and "physician" not in reply.lower() and "doctor" not in reply.lower():
        reply = (
            f"{reply}\n\nSafety reminder: {WELLNESS_DISCLAIMER}"
        )

    return reply, safety_flagged
