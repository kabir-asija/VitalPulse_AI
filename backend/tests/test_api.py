"""End-to-end backend tests covering auth, refresh revocation, isolation, tracker, and Groq."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
import json
from types import SimpleNamespace

import jwt

from app.core.config import get_settings
from app.services import groq_service


def _register_user(client, email: str, name: str = "Aarav Sharma", password: str = "StrongPass1"):
    res = client.post(
        "/api/auth/register",
        json={"email": email, "full_name": name, "password": password},
    )
    assert res.status_code == 201, res.text
    return res.json()


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health_check(client, monkeypatch):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}

    db_res = client.get("/health/db")
    assert db_res.status_code == 200
    assert db_res.json() == {"status": "ok", "database": "connected"}

    monkeypatch.setattr(
        "main.check_groq_connectivity",
        lambda: (True, "llama-3.3-70b-versatile"),
    )
    groq_res = client.get("/health/groq")
    assert groq_res.status_code == 200
    assert groq_res.json() == {
        "status": "ok",
        "groq": "connected",
        "model": "llama-3.3-70b-versatile",
    }


def test_auth_register_duplicate_login_and_me(client):
    reg = _register_user(client, "user1@example.com")
    assert "access_token" in reg
    assert "refresh_token" in reg
    assert "password_hash" not in reg["user"]
    token = reg["access_token"]

    me = client.get("/api/auth/me", headers=_auth_headers(token))
    assert me.status_code == 200
    assert me.json()["email"] == "user1@example.com"
    assert "password_hash" not in me.json()

    dup = client.post(
        "/api/auth/register",
        json={"email": "user1@example.com", "full_name": "Dup", "password": "StrongPass1"},
    )
    assert dup.status_code == 409

    bad_login = client.post(
        "/api/auth/login",
        json={"email": "user1@example.com", "password": "WrongPassword9"},
    )
    assert bad_login.status_code == 401

    good_login = client.post(
        "/api/auth/login",
        json={"email": "user1@example.com", "password": "StrongPass1"},
    )
    assert good_login.status_code == 200
    assert "access_token" in good_login.json()
    assert "refresh_token" in good_login.json()


def test_expired_access_token_and_unauthorized_access(client):
    # No token
    res = client.get("/api/auth/me")
    assert res.status_code == 401

    res_prof = client.get("/api/v1/profile")
    assert res_prof.status_code == 401

    # Expired access token
    reg = _register_user(client, "expired@example.com")
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expired_payload = {
        "sub": reg["user"]["id"],
        "email": reg["user"]["email"],
        "type": "access",
        "iat": int((now - timedelta(hours=2)).timestamp()),
        "exp": int((now - timedelta(hours=1)).timestamp()),
    }
    expired_token = jwt.encode(
        expired_payload,
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )

    expired_res = client.get("/api/auth/me", headers=_auth_headers(expired_token))
    assert expired_res.status_code == 401


def test_refresh_rotation_and_logout_revocation(client):
    reg = _register_user(client, "refresh@example.com")
    refresh_1 = reg["refresh_token"]

    # Refresh rotates token and issues new pair
    ref_res = client.post(
        "/api/auth/refresh",
        json={"refresh_token": refresh_1},
    )
    assert ref_res.status_code == 200, ref_res.text
    refresh_2 = ref_res.json()["refresh_token"]
    assert refresh_2 != refresh_1

    # Reusing already-rotated refresh_1 must be rejected and revoke family
    reuse_res = client.post(
        "/api/auth/refresh",
        json={"refresh_token": refresh_1},
    )
    assert reuse_res.status_code == 401

    # refresh_2 was also revoked due to reuse detection
    revoked_res = client.post(
        "/api/auth/refresh",
        json={"refresh_token": refresh_2},
    )
    assert revoked_res.status_code == 401

    # Login again and test explicit logout revocation
    login_res = client.post(
        "/api/auth/login",
        json={"email": "refresh@example.com", "password": "StrongPass1"},
    )
    assert login_res.status_code == 200
    refresh_3 = login_res.json()["refresh_token"]

    logout_res = client.post(
        "/api/auth/logout",
        json={"refresh_token": refresh_3},
    )
    assert logout_res.status_code == 200

    post_logout_refresh = client.post(
        "/api/auth/refresh",
        json={"refresh_token": refresh_3},
    )
    assert post_logout_refresh.status_code == 401


def test_profile_update_and_safety_screening(client):
    reg = _register_user(client, "profile@example.com")
    headers = _auth_headers(reg["access_token"])

    res = client.put(
        "/api/v1/profile",
        headers=headers,
        json={
            "date_of_birth": "1996-05-15",
            "gender": "male",
            "height_cm": 175,
            "current_weight_kg": 76,
            "target_weight_kg": 72,
            "fitness_goal": "fat_loss",
            "activity_level": "moderate",
            "dietary_preference": "indian_vegetarian",
            "allergies": ["peanuts", "peanuts"],
            "health_conditions": ["hypertension"],
            "workout_preference": "home",
            "workout_level": "beginner",
            "injuries": ["knee"],
            "daily_calorie_target": 1200,
            "daily_water_target_ml": 3000,
            "daily_steps_target": 9000,
            "recalculate_targets": False,
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["user_id"] == reg["user"]["id"]
    assert data["daily_calorie_target"] == 1500
    assert data["allergies"] == ["peanuts"]
    assert any("Allergy screening" in w for w in data["safety_warnings"])
    assert any("hypertension" in w.lower() for w in data["safety_warnings"])
    assert any("Injury modification" in w for w in data["safety_warnings"])


def test_tracker_and_user_isolation(client):
    user_a = _register_user(client, "a@example.com", "User A")
    user_b = _register_user(client, "b@example.com", "User B")
    headers_a = _auth_headers(user_a["access_token"])
    headers_b = _auth_headers(user_b["access_token"])

    today_str = date.today().isoformat()
    log_res = client.put(
        "/api/v1/tracker/daily",
        headers=headers_a,
        json={
            "log_date": today_str,
            "weight_kg": 74.5,
            "water_ml": 2200,
            "sleep_hours": 7.5,
            "steps": 8500,
            "calories_consumed": 1850,
            "protein_g": 110,
            "carbs_g": 210,
            "fat_g": 55,
            "notes": "Good energy today",
        },
    )
    assert log_res.status_code == 200, log_res.text

    w_res = client.post(
        "/api/v1/tracker/workouts",
        headers=headers_a,
        json={
            "workout_date": today_str,
            "title": "Upper Body Dumbbell Session",
            "workout_type": "strength",
            "duration_minutes": 45,
            "calories_burned": 310,
            "intensity": "moderate",
        },
    )
    assert w_res.status_code == 201, w_res.text
    workout_id = w_res.json()["id"]

    # User B must not see or delete User A's workout or daily logs
    b_dash = client.get("/api/v1/dashboard/summary", headers=headers_b)
    assert b_dash.status_code == 200
    assert b_dash.json()["today"]["calories_consumed"] == 0
    assert b_dash.json()["recent_workouts"] == []

    del_res = client.delete(f"/api/v1/tracker/workouts/{workout_id}", headers=headers_b)
    assert del_res.status_code == 404

    a_dash = client.get("/api/v1/dashboard/summary", headers=headers_a)
    assert a_dash.status_code == 200
    assert a_dash.json()["today"]["calories_consumed"] == 1850
    assert a_dash.json()["today"]["workout_minutes_today"] == 45
    assert len(a_dash.json()["weekly_trends"]) == 7


def test_ai_diet_workout_and_assistant_with_mocked_groq(client, monkeypatch):
    user = _register_user(client, "ai@example.com")
    headers = _auth_headers(user["access_token"])

    client.put(
        "/api/v1/profile",
        headers=headers,
        json={
            "date_of_birth": "1995-03-10",
            "gender": "female",
            "height_cm": 164,
            "current_weight_kg": 62,
            "fitness_goal": "general_fitness",
            "activity_level": "moderate",
            "dietary_preference": "indian_vegetarian",
            "allergies": ["cashew"],
            "injuries": ["knee"],
        },
    )

    diet_json = {
        "title": "Balanced Indian Vegetarian Day",
        "summary": "High-protein vegetarian Indian meals.",
        "days": [
            {
                "day_label": "Day 1",
                "total_calories": 1800,
                "total_protein_g": 85,
                "total_carbs_g": 220,
                "total_fat_g": 55,
                "meals": [
                    {
                        "slot": "breakfast",
                        "name": "Moong Dal Chilla with Curd",
                        "serving_size": "2 chillas + 100g curd",
                        "calories": 420,
                        "protein_g": 22,
                        "carbs_g": 50,
                        "fat_g": 12,
                        "ingredients": ["Moong dal", "Curd", "Coriander"],
                        "recipe_steps": ["Soak dal", "Blend batter", "Cook on tawa"],
                        "substitutions": [
                            {
                                "alternative_name": "Besan Chilla",
                                "reason": "Similar protein profile",
                                "serving_size": "2 chillas",
                            }
                        ],
                    }
                ],
            }
        ],
        "grocery_list": [
            {"category": "Lentils & Dairy", "items": ["Yellow moong dal", "Curd"]}
        ],
    }

    workout_json = {
        "title": "Knee-Friendly Home Strength",
        "summary": "Balanced weekly home routine.",
        "schedule": [
            {
                "day_label": "Monday",
                "is_rest_day": False,
                "focus": "Lower Body Controlled",
                "warmup": "5 min marching",
                "exercises": [
                    {
                        "name": "Jump Squat",
                        "sets": 3,
                        "reps": "10",
                        "rest_seconds": 60,
                        "description": "Explosive squat.",
                        "alternatives": ["Glute Bridge", "Wall Sit"],
                    }
                ],
                "cooldown": "5 min hamstring stretch",
                "safety_notes": "Keep knees aligned.",
            }
        ],
    }

    class FakeCompletions:
        def create(self, **kwargs):
            prompt = kwargs["messages"][-1]["content"]
            if "Indian meal plan" in prompt:
                content = json.dumps(diet_json)
            elif "weekly workout schedule" in prompt:
                content = json.dumps(workout_json)
            else:
                content = "Focus on balanced meals and consult a physician for medical symptoms."
            return SimpleNamespace(
                choices=[SimpleNamespace(message=SimpleNamespace(content=content))]
            )

    class FakeGroqClient:
        chat = SimpleNamespace(completions=FakeCompletions())

    monkeypatch.setattr(groq_service, "get_groq_client", lambda: (FakeGroqClient(), "llama-3.3-70b-versatile"))
    monkeypatch.setattr(groq_service, "_get_groq_client", lambda: (FakeGroqClient(), "llama-3.3-70b-versatile"))

    diet_res = client.post(
        "/api/v1/diet/generate",
        headers=headers,
        json={"plan_scope": "daily"},
    )
    assert diet_res.status_code == 201, diet_res.text
    assert diet_res.json()["plan_data"]["title"] == "Balanced Indian Vegetarian Day"

    workout_res = client.post(
        "/api/v1/workout/generate",
        headers=headers,
        json={"location": "home", "level": "beginner", "days_per_week": 4},
    )
    assert workout_res.status_code == 201, workout_res.text
    assert any("Jump Squat" in w for w in workout_res.json()["safety_warnings"])

    chat_res = client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "Can you diagnose my knee pain and prescribe medication?"},
    )
    assert chat_res.status_code == 200, chat_res.text
    assert chat_res.json()["assistant_message"]["safety_flagged"] is True


def test_missing_groq_key_returns_503_safely(client, monkeypatch):
    user = _register_user(client, "nokey@example.com")
    headers = _auth_headers(user["access_token"])

    monkeypatch.setenv("GROQ_API_KEY", "")
    groq_service.get_settings.cache_clear()

    res = client.post(
        "/api/v1/diet/generate",
        headers=headers,
        json={"plan_scope": "daily"},
    )
    assert res.status_code == 503
    assert "GROQ_API_KEY" in res.json()["detail"]
    monkeypatch.setenv("GROQ_API_KEY", "test-groq-placeholder-key")
    groq_service.get_settings.cache_clear()


def test_rate_limiting_enforced_on_auth(client, monkeypatch):
    from app.core.rate_limit import limiter

    monkeypatch.setenv("RATE_LIMIT_AUTH", "2/minute")
    groq_service.get_settings.cache_clear()
    limiter.reset()

    for _ in range(2):
        res = client.post(
            "/api/auth/login",
            json={"email": "nobody@example.com", "password": "Password1"},
        )
        assert res.status_code == 401

    limited = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "Password1"},
    )
    assert limited.status_code == 429

    monkeypatch.setenv("RATE_LIMIT_AUTH", "50/minute")
    groq_service.get_settings.cache_clear()
    limiter.reset()


def test_config_validation_reports_missing_names_without_secrets(monkeypatch):
    import pytest

    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("JWT_SECRET", "")
    monkeypatch.setenv("JWT_SECRET_KEY", "")
    monkeypatch.setenv("GROQ_API_KEY", "")
    monkeypatch.setenv("GROQ_MODEL", "")
    monkeypatch.setenv("FRONTEND_URL", "")
    monkeypatch.setenv("FRONTEND_ORIGIN", "")
    get_settings.cache_clear()

    with pytest.raises(ValueError) as exc_info:
        get_settings()

    msg = str(exc_info.value)
    assert "DATABASE_URL" in msg
    assert "JWT_SECRET" in msg
    assert "GROQ_API_KEY" in msg
    assert "GROQ_MODEL" in msg
    assert "FRONTEND_URL" in msg

    get_settings.cache_clear()


def test_meal_logging_sync_and_isolation(client):
    user_a = _register_user(client, "meala@example.com", "Meal A")
    user_b = _register_user(client, "mealb@example.com", "Meal B")
    headers_a = _auth_headers(user_a["access_token"])
    headers_b = _auth_headers(user_b["access_token"])

    today_str = date.today().isoformat()
    m1 = client.post(
        "/api/v1/tracker/meals",
        headers=headers_a,
        json={
            "meal_date": today_str,
            "slot": "breakfast",
            "food_name": "Poha with Peanuts",
            "serving_size": "1 bowl",
            "calories": 380,
            "protein_g": 10,
            "carbs_g": 58,
            "fat_g": 12,
            "sync_daily_totals": True,
        },
    )
    assert m1.status_code == 201, m1.text

    m2 = client.post(
        "/api/v1/tracker/meals",
        headers=headers_a,
        json={
            "meal_date": today_str,
            "slot": "lunch",
            "food_name": "Rajma Chawal",
            "serving_size": "1 plate",
            "calories": 620,
            "protein_g": 22,
            "carbs_g": 98,
            "fat_g": 14,
            "sync_daily_totals": True,
        },
    )
    assert m2.status_code == 201, m2.text
    lunch_id = m2.json()["id"]

    dash_a = client.get("/api/v1/dashboard/summary", headers=headers_a)
    assert dash_a.status_code == 200
    assert dash_a.json()["today"]["calories_consumed"] == 1000
    assert dash_a.json()["today"]["protein_g"] == 32.0
    assert len(dash_a.json()["recent_meals"]) == 2

    # User B cannot delete or see User A's meals
    assert client.delete(f"/api/v1/tracker/meals/{lunch_id}", headers=headers_b).status_code == 404
    assert client.get("/api/v1/tracker/meals", headers=headers_b).json() == []

    # Deleting lunch rolls back daily totals cleanly
    assert client.delete(f"/api/v1/tracker/meals/{lunch_id}", headers=headers_a).status_code == 204
    dash_after = client.get("/api/v1/dashboard/summary", headers=headers_a)
    assert dash_after.json()["today"]["calories_consumed"] == 380


def test_habits_streaks_reports_and_monthly_analytics(client):
    user_a = _register_user(client, "habita@example.com", "Habit A")
    user_b = _register_user(client, "habitb@example.com", "Habit B")
    headers_a = _auth_headers(user_a["access_token"])
    headers_b = _auth_headers(user_b["access_token"])

    h_res = client.post(
        "/api/v1/habits",
        headers=headers_a,
        json={"title": "Drink 2.5L Water", "category": "hydration", "target_per_week": 7},
    )
    assert h_res.status_code == 201, h_res.text
    habit_id = h_res.json()["id"]
    assert h_res.json()["completed_today"] is False
    assert h_res.json()["current_streak"] == 0

    tog_res = client.post(
        f"/api/v1/habits/{habit_id}/toggle",
        headers=headers_a,
        json={"completed": True},
    )
    assert tog_res.status_code == 200
    assert tog_res.json()["completed_today"] is True
    assert tog_res.json()["current_streak"] == 1
    assert tog_res.json()["completions_this_week"] == 1

    # Isolation check
    assert client.post(
        f"/api/v1/habits/{habit_id}/toggle",
        headers=headers_b,
        json={"completed": False},
    ).status_code == 404
    assert client.delete(f"/api/v1/habits/{habit_id}", headers=headers_b).status_code == 404

    # Log daily entry & workout then check 30d analytics + weekly report
    today_str = date.today().isoformat()
    client.put(
        "/api/v1/tracker/daily",
        headers=headers_a,
        json={
            "log_date": today_str,
            "weight_kg": 70.0,
            "water_ml": 2600,
            "sleep_hours": 8.0,
            "steps": 9200,
            "calories_consumed": 1950,
            "protein_g": 105,
            "carbs_g": 210,
            "fat_g": 60,
        },
    )
    client.post(
        "/api/v1/tracker/workouts",
        headers=headers_a,
        json={
            "workout_date": today_str,
            "title": "Evening Run",
            "workout_type": "cardio",
            "duration_minutes": 35,
            "calories_burned": 300,
            "intensity": "moderate",
        },
    )

    monthly_res = client.get("/api/v1/dashboard/summary?range=30d", headers=headers_a)
    assert monthly_res.status_code == 200, monthly_res.text
    monthly = monthly_res.json()
    assert monthly["range"] == "30d"
    assert len(monthly["weekly_trends"]) == 30
    assert monthly["period_stats"]["total_workout_minutes"] == 35

    report_res = client.get("/api/v1/reports/weekly", headers=headers_a)
    assert report_res.status_code == 200, report_res.text
    rep = report_res.json()
    assert rep["days_logged"] == 1
    assert rep["workouts_completed"] == 1
    assert rep["active_habits_count"] == 1
    assert rep["habit_completion_rate_pct"] > 0

    assert client.delete(f"/api/v1/habits/{habit_id}", headers=headers_a).status_code == 204


def test_diet_single_meal_regeneration_with_mocked_groq(client, monkeypatch):
    user = _register_user(client, "swap@example.com")
    headers = _auth_headers(user["access_token"])

    diet_json = {
        "title": "Indian Veg Plan",
        "summary": "Balanced meals.",
        "days": [
            {
                "day_label": "Day 1",
                "total_calories": 420,
                "total_protein_g": 22,
                "total_carbs_g": 50,
                "total_fat_g": 12,
                "meals": [
                    {
                        "slot": "breakfast",
                        "name": "Moong Dal Chilla",
                        "serving_size": "2 chillas",
                        "calories": 420,
                        "protein_g": 22,
                        "carbs_g": 50,
                        "fat_g": 12,
                        "ingredients": ["Moong dal"],
                        "recipe_steps": ["Cook on tawa"],
                        "substitutions": [],
                    }
                ],
            }
        ],
        "grocery_list": [{"category": "Pantry", "items": ["Moong dal"]}],
    }

    swapped_meal_json = {
        "slot": "breakfast",
        "name": "Besan Chilla with Mint Chutney",
        "serving_size": "2 chillas + 2 tbsp chutney",
        "calories": 390,
        "protein_g": 20,
        "carbs_g": 46,
        "fat_g": 11,
        "ingredients": ["Besan", "Mint", "Spices"],
        "recipe_steps": ["Whisk batter", "Cook on pan"],
        "substitutions": [],
    }

    class FakeCompletions:
        def create(self, **kwargs):
            prompt = kwargs["messages"][-1]["content"]
            content = json.dumps(swapped_meal_json) if "Replace '" in prompt else json.dumps(diet_json)
            return SimpleNamespace(
                choices=[SimpleNamespace(message=SimpleNamespace(content=content))]
            )

    class FakeGroqClient:
        chat = SimpleNamespace(completions=FakeCompletions())

    monkeypatch.setattr(groq_service, "get_groq_client", lambda: (FakeGroqClient(), "llama-3.3-70b-versatile"))
    monkeypatch.setattr(groq_service, "_get_groq_client", lambda: (FakeGroqClient(), "llama-3.3-70b-versatile"))

    gen_res = client.post("/api/v1/diet/generate", headers=headers, json={"plan_scope": "daily"})
    assert gen_res.status_code == 201
    plan_id = gen_res.json()["id"]

    swap_res = client.post(
        f"/api/v1/diet/plans/{plan_id}/regenerate-meal",
        headers=headers,
        json={"day_label": "Day 1", "slot": "breakfast", "reason": "Want besan instead"},
    )
    assert swap_res.status_code == 200, swap_res.text
    updated_day = swap_res.json()["plan_data"]["days"][0]
    assert updated_day["meals"][0]["name"] == "Besan Chilla with Mint Chutney"
    assert updated_day["total_calories"] == 390


def test_account_export_and_verified_deletion(client):
    reg = _register_user(client, "exportdel@example.com", "Export User", "StrongPass1")
    headers = _auth_headers(reg["access_token"])

    client.post(
        "/api/v1/habits",
        headers=headers,
        json={"title": "Morning Walk", "category": "fitness", "target_per_week": 5},
    )

    exp_res = client.get("/api/v1/account/export", headers=headers)
    assert exp_res.status_code == 200, exp_res.text
    exported = exp_res.json()
    assert exported["user"]["email"] == "exportdel@example.com"
    assert "password_hash" not in exported["user"]
    assert len(exported["habits"]) == 1

    # Wrong password rejected
    bad_del = client.request(
        "DELETE",
        "/api/v1/account",
        headers=headers,
        json={"password": "WrongPassword9", "confirmation": "DELETE"},
    )
    assert bad_del.status_code == 403

    # Valid password deletes user and cascades
    good_del = client.request(
        "DELETE",
        "/api/v1/account",
        headers=headers,
        json={"password": "StrongPass1", "confirmation": "DELETE"},
    )
    assert good_del.status_code == 204

    assert client.get("/api/auth/me", headers=headers).status_code == 401

