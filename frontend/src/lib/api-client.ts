import type {
  AssistantChatResponse,
  ChatMessage,
  DailyHealthLog,
  DailyHealthLogPayload,
  DashboardSummary,
  DietaryPreference,
  Habit,
  HabitCategory,
  MealLog,
  MealLogCreatePayload,
  MealSlot,
  ProfileUpdatePayload,
  SavedMealPlan,
  SavedWorkoutPlan,
  TokenResponse,
  User,
  UserProfile,
  WeeklyProgressReport,
  WorkoutLevel,
  WorkoutLocation,
  WorkoutLog,
  WorkoutLogCreatePayload,
} from "@/types/api";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/$/, "");

const ACCESS_TOKEN_KEY = "vitalpulse_access_token";
const REFRESH_TOKEN_KEY = "vitalpulse_refresh_token";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getStoredRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setStoredTokens(
  accessToken: string | null,
  refreshToken: string | null
): void {
  if (typeof window === "undefined") return;
  if (accessToken) {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  } else {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  }
  if (refreshToken) {
    window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  } else {
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
}

let inFlightRefresh: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return null;

  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!res.ok) {
          setStoredTokens(null, null);
          return null;
        }
        const data = (await res.json()) as TokenResponse;
        setStoredTokens(data.access_token, data.refresh_token);
        return data.access_token;
      } catch {
        return null;
      } finally {
        inFlightRefresh = null;
      }
    })();
  }
  return inFlightRefresh;
}

async function apiRequest<T>(
  fullPath: string,
  options: RequestInit = {},
  requiresAuth = true,
  allowRetry = true
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }

  if (requiresAuth) {
    let token = getStoredToken();
    if (!token) {
      token = await attemptTokenRefresh();
    }
    if (!token) {
      throw new ApiError("Authentication required.", 401);
    }
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${fullPath}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      "Could not connect to the backend API server. Verify the FastAPI server is running.",
      0
    );
  }

  if (response.status === 401 && requiresAuth && allowRetry) {
    const newAccessToken = await attemptTokenRefresh();
    if (newAccessToken) {
      return apiRequest<T>(fullPath, options, requiresAuth, false);
    }
    setStoredTokens(null, null);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const detail =
      data &&
      typeof data === "object" &&
      "detail" in data &&
      typeof (data as { detail: unknown }).detail === "string"
        ? (data as { detail: string }).detail
        : `Request failed with status ${response.status}.`;
    if (response.status === 401 && requiresAuth) {
      setStoredTokens(null, null);
    }
    throw new ApiError(detail, response.status);
  }

  return data as T;
}

export const authApi = {
  register: (payload: {
    email: string;
    full_name: string;
    password: string;
  }) =>
    apiRequest<TokenResponse>(
      "/api/auth/register",
      { method: "POST", body: JSON.stringify(payload) },
      false
    ),

  login: (payload: { email: string; password: string }) =>
    apiRequest<TokenResponse>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify(payload) },
      false
    ),

  refresh: (refreshToken: string) =>
    apiRequest<TokenResponse>(
      "/api/auth/refresh",
      { method: "POST", body: JSON.stringify({ refresh_token: refreshToken }) },
      false
    ),

  logout: (refreshToken: string | null) =>
    apiRequest<{ detail: string }>(
      "/api/auth/logout",
      {
        method: "POST",
        body: JSON.stringify({ refresh_token: refreshToken }),
      },
      false
    ),

  me: () => apiRequest<User>("/api/auth/me"),
};

export const profileApi = {
  get: () => apiRequest<UserProfile>("/api/v1/profile"),
  update: (payload: ProfileUpdatePayload) =>
    apiRequest<UserProfile>("/api/v1/profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};

export const dashboardApi = {
  summary: (range: "7d" | "30d" = "7d") =>
    apiRequest<DashboardSummary>(`/api/v1/dashboard/summary?range=${range}`),
};

export const trackerApi = {
  listDaily: (days = 30) =>
    apiRequest<DailyHealthLog[]>(`/api/v1/tracker/daily?days=${days}`),
  upsertDaily: (payload: DailyHealthLogPayload) =>
    apiRequest<DailyHealthLog>("/api/v1/tracker/daily", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  listMeals: (days = 30) =>
    apiRequest<MealLog[]>(`/api/v1/tracker/meals?days=${days}`),
  createMeal: (payload: MealLogCreatePayload) =>
    apiRequest<MealLog>("/api/v1/tracker/meals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteMeal: (id: string) =>
    apiRequest<void>(`/api/v1/tracker/meals/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  listWorkouts: (days = 30) =>
    apiRequest<WorkoutLog[]>(`/api/v1/tracker/workouts?days=${days}`),
  createWorkout: (payload: WorkoutLogCreatePayload) =>
    apiRequest<WorkoutLog>("/api/v1/tracker/workouts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteWorkout: (id: string) =>
    apiRequest<void>(`/api/v1/tracker/workouts/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
};

export const dietApi = {
  listPlans: () => apiRequest<SavedMealPlan[]>("/api/v1/diet/plans"),
  generate: (payload: {
    plan_scope: "daily" | "weekly";
    diet_type?: DietaryPreference;
    target_calories?: number;
    cuisine_notes?: string | null;
  }) =>
    apiRequest<SavedMealPlan>("/api/v1/diet/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  regenerateMeal: (
    planId: string,
    payload: { day_label: string; slot: MealSlot; reason?: string | null }
  ) =>
    apiRequest<SavedMealPlan>(
      `/api/v1/diet/plans/${encodeURIComponent(planId)}/regenerate-meal`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  deletePlan: (id: string) =>
    apiRequest<void>(`/api/v1/diet/plans/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
};

export const workoutApi = {
  listPlans: () => apiRequest<SavedWorkoutPlan[]>("/api/v1/workout/plans"),
  generate: (payload: {
    location?: WorkoutLocation;
    level?: WorkoutLevel;
    days_per_week: number;
    focus_notes?: string | null;
  }) =>
    apiRequest<SavedWorkoutPlan>("/api/v1/workout/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deletePlan: (id: string) =>
    apiRequest<void>(`/api/v1/workout/plans/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
};

export const assistantApi = {
  history: () => apiRequest<ChatMessage[]>("/api/v1/assistant/history"),
  chat: (payload: { message: string; include_profile_context: boolean }) =>
    apiRequest<AssistantChatResponse>("/api/v1/assistant/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  clearHistory: () =>
    apiRequest<void>("/api/v1/assistant/history", { method: "DELETE" }),
};

export const habitsApi = {
  list: () => apiRequest<Habit[]>("/api/v1/habits"),
  create: (payload: {
    title: string;
    category: HabitCategory;
    target_per_week: number;
  }) =>
    apiRequest<Habit>("/api/v1/habits", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  toggle: (
    habitId: string,
    payload: { completed_date?: string; completed: boolean }
  ) =>
    apiRequest<Habit>(`/api/v1/habits/${encodeURIComponent(habitId)}/toggle`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  delete: (habitId: string) =>
    apiRequest<void>(`/api/v1/habits/${encodeURIComponent(habitId)}`, {
      method: "DELETE",
    }),
};

export const reportsApi = {
  weekly: () => apiRequest<WeeklyProgressReport>("/api/v1/reports/weekly"),
};

export const accountApi = {
  exportData: () => apiRequest<Record<string, unknown>>("/api/v1/account/export"),
  deleteAccount: (payload: { password: string; confirmation: string }) =>
    apiRequest<void>("/api/v1/account", {
      method: "DELETE",
      body: JSON.stringify(payload),
    }),
};
