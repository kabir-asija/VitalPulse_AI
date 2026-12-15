"""Health & wellness safety guardrails and non-medical disclaimers."""

from __future__ import annotations

from datetime import date

from app.models.entities import UserProfile

WELLNESS_DISCLAIMER = (
    "General wellness estimate only — not medical advice or clinically verified "
    "nutrition data. Consult a qualified physician or registered dietitian before "
    "starting an intense diet or exercise program, especially if you have health "
    "conditions, allergies, or injuries."
)

SENSITIVE_CONDITIONS = {
    "diabetes",
    "hypertension",
    "high blood pressure",
    "heart",
    "cardiac",
    "kidney",
    "renal",
    "thyroid",
    "pregnancy",
    "pregnant",
    "eating disorder",
    "anorexia",
    "bulimia",
    "asthma",
}

INJURY_EXERCISE_RISKS: dict[str, list[str]] = {
    "knee": ["jump squat", "box jump", "deep lunge", "plyometric", "heavy squat", "running"],
    "back": ["deadlift", "good morning", "barbell row", "sit-up", "heavy squat"],
    "shoulder": ["overhead press", "upright row", "dip", "behind-the-neck", "handstand"],
    "wrist": ["push-up", "plank", "front squat", "burpee"],
    "ankle": ["jump rope", "box jump", "sprint", "plyometric", "calf jump"],
    "neck": ["shrug", "behind-the-neck", "crunch", "headstand"],
    "hip": ["deep squat", "bulgarian split squat", "hurdle", "heavy deadlift"],
}


def calculate_age(date_of_birth: date | None) -> int | None:
    if not date_of_birth:
        return None
    today = date.today()
    years = today.year - date_of_birth.year
    if (today.month, today.day) < (date_of_birth.month, date_of_birth.day):
        years -= 1
    return max(0, years)


def minimum_safe_calories(gender: str | None) -> int:
    """Return conservative daily calorie floor to avoid extreme-deficit diets."""
    if gender and gender.strip().lower() == "male":
        return 1500
    return 1200


def compute_recommended_calories(profile: UserProfile) -> tuple[int, list[str]]:
    """Estimate daily calories via Mifflin-St Jeor when biometrics exist, bounded safely."""
    warnings: list[str] = []
    floor = minimum_safe_calories(profile.gender)
    age = calculate_age(profile.date_of_birth)

    if not (profile.current_weight_kg and profile.height_cm and age):
        target = max(floor, profile.daily_calorie_target or 2000)
        if profile.daily_calorie_target and profile.daily_calorie_target < floor:
            warnings.append(
                f"Target calories raised to {floor} kcal/day to avoid an unsafe extreme calorie deficit."
            )
        return target, warnings

    sex_offset = 5 if (profile.gender or "").lower() == "male" else -161
    bmr = (10 * profile.current_weight_kg) + (6.25 * profile.height_cm) - (5 * age) + sex_offset

    multipliers = {
        "sedentary": 1.2,
        "light": 1.375,
        "moderate": 1.55,
        "active": 1.725,
        "very_active": 1.9,
    }
    tdee = bmr * multipliers.get(profile.activity_level, 1.55)

    goal_adjustments = {
        "fat_loss": -400,
        "muscle_gain": 300,
        "maintenance": 0,
        "endurance": 200,
        "general_fitness": 0,
    }
    raw_target = round(tdee + goal_adjustments.get(profile.fitness_goal, 0))

    if raw_target < floor:
        warnings.append(
            f"Estimated target was clamped to {floor} kcal/day to prevent an extreme calorie deficit."
        )
        raw_target = floor

    return min(4500, raw_target), warnings


def screen_profile_safety(profile: UserProfile) -> list[str]:
    """Generate safety flags for allergies, health conditions, and injuries."""
    warnings: list[str] = []

    if profile.allergies:
        warnings.append(
            f"Allergy screening active ({', '.join(profile.allergies)}): verify every ingredient label before consuming."
        )

    for condition in profile.health_conditions or []:
        lowered = condition.lower()
        if any(key in lowered for key in SENSITIVE_CONDITIONS):
            warnings.append(
                f"Reported health condition ('{condition}'): seek medical clearance before making major dietary or training changes."
            )
            break

    if profile.injuries or profile.exercise_limitations:
        injury_list = ", ".join(profile.injuries) if profile.injuries else "reported limitations"
        warnings.append(
            f"Injury modification active ({injury_list}): stop immediately if you feel sharp pain, numbness, or dizziness."
        )

    return warnings


def flag_unsafe_exercises(
    exercise_names: list[str],
    injuries: list[str],
) -> list[str]:
    """Flag exercises that may aggravate user-reported injuries."""
    flags: list[str] = []
    if not injuries:
        return flags

    injury_text = " ".join(injuries).lower()
    lowered_exercises = [(name, name.lower()) for name in exercise_names]

    for body_part, risky_patterns in INJURY_EXERCISE_RISKS.items():
        if body_part in injury_text:
            for original_name, ex_lower in lowered_exercises:
                if any(pattern in ex_lower for pattern in risky_patterns):
                    flags.append(
                        f"Caution: '{original_name}' may stress your {body_part}. Use the provided low-impact alternative or consult a physiotherapist."
                    )
    return flags
