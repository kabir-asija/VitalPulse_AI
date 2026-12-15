export interface User {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export type FitnessGoal =
  | "fat_loss"
  | "muscle_gain"
  | "maintenance"
  | "endurance"
  | "general_fitness";

export type ActivityLevel =
  | "sedentary"
  | "light"
  | "moderate"
  | "active"
  | "very_active";

export type DietaryPreference =
  | "indian_vegetarian"
  | "indian_non_vegetarian"
  | "eggetarian"
  | "vegan"
  | "jain_vegetarian";

export type WorkoutPreference = "home" | "gym" | "hybrid";
export type WorkoutLocation = WorkoutPreference;
export type WorkoutLevel = "beginner" | "intermediate" | "advanced";
export type GenderOption = "male" | "female" | "other" | "prefer_not_to_say";

export interface UserProfile {
  id: string;
  user_id: string;
  date_of_birth: string | null;
  age: number | null;
  gender: GenderOption | null;
  height_cm: number | null;
  current_weight_kg: number | null;
  target_weight_kg: number | null;
  fitness_goal: FitnessGoal;
  activity_level: ActivityLevel;
  dietary_preference: DietaryPreference;
  allergies: string[];
  health_conditions: string[];
  workout_preference: WorkoutPreference;
  workout_level: WorkoutLevel;
  injuries: string[];
  exercise_limitations: string | null;
  daily_calorie_target: number;
  daily_water_target_ml: number;
  daily_steps_target: number;
  recommended_calories: number;
  safety_warnings: string[];
  disclaimer: string;
  created_at: string;
  updated_at: string;
}

export interface ProfileUpdatePayload {
  date_of_birth: string | null;
  gender: GenderOption | null;
  height_cm: number | null;
  current_weight_kg: number | null;
  target_weight_kg: number | null;
  fitness_goal: FitnessGoal;
  activity_level: ActivityLevel;
  dietary_preference: DietaryPreference;
  allergies: string[];
  health_conditions: string[];
  workout_preference: WorkoutPreference;
  workout_level: WorkoutLevel;
  injuries: string[];
  exercise_limitations: string | null;
  daily_calorie_target: number;
  daily_water_target_ml: number;
  daily_steps_target: number;
  recalculate_targets: boolean;
}

export interface DailyHealthLog {
  id: string;
  log_date: string;
  weight_kg: number | null;
  water_ml: number;
  sleep_hours: number | null;
  steps: number;
  calories_consumed: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  notes: string | null;
  updated_at: string;
}

export interface DailyHealthLogPayload {
  log_date: string;
  weight_kg: number | null;
  water_ml: number;
  sleep_hours: number | null;
  steps: number;
  calories_consumed: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  notes: string | null;
}

export type MealSlot = "breakfast" | "lunch" | "snacks" | "dinner";

export interface MealLog {
  id: string;
  meal_date: string;
  slot: MealSlot;
  food_name: string;
  serving_size: string | null;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  notes: string | null;
  created_at: string;
}

export interface MealLogCreatePayload {
  meal_date: string;
  slot: MealSlot;
  food_name: string;
  serving_size: string | null;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  notes: string | null;
  sync_daily_totals: boolean;
}

export type WorkoutType =
  | "strength"
  | "cardio"
  | "mobility"
  | "yoga"
  | "hiit"
  | "sports"
  | "walk";
export type WorkoutIntensity = "low" | "moderate" | "high";

export interface WorkoutLog {
  id: string;
  workout_date: string;
  title: string;
  workout_type: WorkoutType;
  duration_minutes: number;
  calories_burned: number;
  intensity: WorkoutIntensity;
  notes: string | null;
  created_at: string;
}

export interface WorkoutLogCreatePayload {
  workout_date: string;
  title: string;
  workout_type: WorkoutType;
  duration_minutes: number;
  calories_burned: number;
  intensity: WorkoutIntensity;
  notes: string | null;
}

export interface WeeklyTrendPoint {
  date: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  water_ml: number;
  steps: number;
  weight_kg: number | null;
  sleep_hours: number | null;
  workout_minutes: number;
}

export interface TodaySummary {
  date: string;
  calories_consumed: number;
  calorie_target: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  water_ml: number;
  water_target_ml: number;
  steps: number;
  steps_target: number;
  sleep_hours: number | null;
  current_weight_kg: number | null;
  target_weight_kg: number | null;
  workout_minutes_today: number;
  workouts_count_today: number;
}

export interface PeriodStats {
  days: number;
  days_logged: number;
  avg_calories: number;
  avg_protein_g: number;
  avg_water_ml: number;
  avg_steps: number;
  avg_sleep_hours: number | null;
  total_workout_minutes: number;
  workouts_count: number;
  weight_change_kg: number | null;
}

export interface DashboardSummary {
  today: TodaySummary;
  range: "7d" | "30d";
  period_stats: PeriodStats;
  weekly_trends: WeeklyTrendPoint[];
  recent_workouts: WorkoutLog[];
  recent_meals: MealLog[];
  safety_warnings: string[];
  disclaimer: string;
}

export type HabitCategory =
  | "nutrition"
  | "hydration"
  | "fitness"
  | "sleep"
  | "mindfulness"
  | "wellness";

export interface Habit {
  id: string;
  title: string;
  category: HabitCategory;
  target_per_week: number;
  is_active: boolean;
  completed_today: boolean;
  current_streak: number;
  completions_this_week: number;
  completed_dates_last_30: string[];
  created_at: string;
}

export interface WeeklyProgressReport {
  period_start: string;
  period_end: string;
  days_logged: number;
  avg_calories: number;
  calorie_target: number;
  avg_protein_g: number;
  avg_carbs_g: number;
  avg_fat_g: number;
  avg_water_ml: number;
  water_target_ml: number;
  avg_steps: number;
  steps_target: number;
  avg_sleep_hours: number | null;
  start_weight_kg: number | null;
  latest_weight_kg: number | null;
  weight_change_kg: number | null;
  workouts_completed: number;
  total_workout_minutes: number;
  meals_logged: number;
  active_habits_count: number;
  habit_completion_rate_pct: number;
  highlights: string[];
  safety_warnings: string[];
  disclaimer: string;
}

export interface MealSubstitution {
  alternative_name: string;
  reason: string;
  serving_size: string;
}

export interface MealEntry {
  slot: "breakfast" | "lunch" | "snacks" | "dinner";
  name: string;
  serving_size: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  ingredients: string[];
  recipe_steps: string[];
  substitutions: MealSubstitution[];
}

export interface DayMealPlan {
  day_label: string;
  total_calories: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  meals: MealEntry[];
}

export interface GroceryCategory {
  category: string;
  items: string[];
}

export interface GeneratedDietPlanPayload {
  title: string;
  summary: string;
  days: DayMealPlan[];
  grocery_list: GroceryCategory[];
  calculation_note: string;
}

export interface SavedMealPlan {
  id: string;
  title: string;
  plan_scope: "daily" | "weekly";
  diet_type: DietaryPreference;
  target_calories: number;
  plan_data: GeneratedDietPlanPayload;
  safety_warnings: string[];
  disclaimer: string;
  created_at: string;
}

export interface ExerciseEntry {
  name: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  description: string;
  alternatives: string[];
}

export interface WorkoutDayPlan {
  day_label: string;
  is_rest_day: boolean;
  focus: string;
  warmup: string;
  exercises: ExerciseEntry[];
  cooldown: string;
  safety_notes: string | null;
}

export interface GeneratedWorkoutPlanPayload {
  title: string;
  summary: string;
  schedule: WorkoutDayPlan[];
}

export interface SavedWorkoutPlan {
  id: string;
  title: string;
  location: WorkoutLocation;
  level: WorkoutLevel;
  days_per_week: number;
  plan_data: GeneratedWorkoutPlanPayload;
  safety_warnings: string[];
  disclaimer: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  safety_flagged: boolean;
  created_at: string;
}

export interface AssistantChatResponse {
  user_message: ChatMessage;
  assistant_message: ChatMessage;
  disclaimer: string;
}
