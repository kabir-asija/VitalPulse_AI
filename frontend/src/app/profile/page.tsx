"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ProtectedShell } from "@/components/layout/protected-shell";
import { accountApi, ApiError, profileApi } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type {
  ActivityLevel,
  DietaryPreference,
  FitnessGoal,
  GenderOption,
  ProfileUpdatePayload,
  UserProfile,
  WorkoutLevel,
  WorkoutPreference,
} from "@/types/api";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ErrorState, PageSkeleton } from "@/components/common/state-views";

function splitCsv(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function ProfilePage() {
  const { logout } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState<GenderOption>("prefer_not_to_say");
  const [heightCm, setHeightCm] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [targetWeightKg, setTargetWeightKg] = useState("");
  const [fitnessGoal, setFitnessGoal] = useState<FitnessGoal>("general_fitness");
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>("moderate");
  const [dietaryPreference, setDietaryPreference] =
    useState<DietaryPreference>("indian_vegetarian");
  const [allergiesText, setAllergiesText] = useState("");
  const [conditionsText, setConditionsText] = useState("");
  const [workoutPreference, setWorkoutPreference] =
    useState<WorkoutPreference>("home");
  const [workoutLevel, setWorkoutLevel] = useState<WorkoutLevel>("beginner");
  const [injuriesText, setInjuriesText] = useState("");
  const [limitations, setLimitations] = useState("");
  const [calorieTarget, setCalorieTarget] = useState("2000");
  const [waterTarget, setWaterTarget] = useState("2500");
  const [stepsTarget, setStepsTarget] = useState("8000");

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const populateForm = useCallback((p: UserProfile) => {
    setProfile(p);
    setDateOfBirth(p.date_of_birth || "");
    setGender((p.gender as GenderOption) || "prefer_not_to_say");
    setHeightCm(p.height_cm != null ? String(p.height_cm) : "");
    setWeightKg(
      p.current_weight_kg != null ? String(p.current_weight_kg) : ""
    );
    setTargetWeightKg(
      p.target_weight_kg != null ? String(p.target_weight_kg) : ""
    );
    setFitnessGoal(p.fitness_goal);
    setActivityLevel(p.activity_level);
    setDietaryPreference(p.dietary_preference);
    setAllergiesText((p.allergies || []).join(", "));
    setConditionsText((p.health_conditions || []).join(", "));
    setWorkoutPreference(p.workout_preference);
    setWorkoutLevel(p.workout_level);
    setInjuriesText((p.injuries || []).join(", "));
    setLimitations(p.exercise_limitations || "");
    setCalorieTarget(String(p.daily_calorie_target));
    setWaterTarget(String(p.daily_water_target_ml));
    setStepsTarget(String(p.daily_steps_target));
  }, []);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await profileApi.get();
      populateForm(data);
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : "Failed to load profile."
      );
    } finally {
      setLoading(false);
    }
  }, [populateForm]);

  useEffect(() => {
    let active = true;
    profileApi
      .get()
      .then((data) => {
        if (active) populateForm(data);
      })
      .catch((err) => {
        if (active) {
          setLoadError(
            err instanceof ApiError ? err.message : "Failed to load profile."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [populateForm]);

  async function submitProfile(recalculate: boolean) {
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    const payload: ProfileUpdatePayload = {
      date_of_birth: dateOfBirth || null,
      gender,
      height_cm: heightCm ? Number(heightCm) : null,
      current_weight_kg: weightKg ? Number(weightKg) : null,
      target_weight_kg: targetWeightKg ? Number(targetWeightKg) : null,
      fitness_goal: fitnessGoal,
      activity_level: activityLevel,
      dietary_preference: dietaryPreference,
      allergies: splitCsv(allergiesText),
      health_conditions: splitCsv(conditionsText),
      workout_preference: workoutPreference,
      workout_level: workoutLevel,
      injuries: splitCsv(injuriesText),
      exercise_limitations: limitations.trim() || null,
      daily_calorie_target: Number(calorieTarget) || 2000,
      daily_water_target_ml: Number(waterTarget) || 2500,
      daily_steps_target: Number(stepsTarget) || 8000,
      recalculate_targets: recalculate,
    };

    try {
      const updated = await profileApi.update(payload);
      populateForm(updated);
      setSaveMessage(
        recalculate
          ? `Profile saved and calorie target updated to ${updated.daily_calorie_target} kcal/day.`
          : "Profile and wellness preferences saved."
      );
    } catch (err) {
      setSaveError(
        err instanceof ApiError ? err.message : "Could not save profile."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ProtectedShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Profile & Safety Settings
            </h1>
            <p className="text-sm text-muted-foreground">
              Your biometrics, dietary preferences, allergies, and injury flags
              shape every AI meal and workout plan.
            </p>
          </div>
          {!loading && profile && (
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => submitProfile(true)}
            >
              <Sparkles className="h-4 w-4 text-primary" />
              Auto-calculate calories ({profile.recommended_calories} kcal)
            </Button>
          )}
        </div>

        {loading && <PageSkeleton />}
        {!loading && loadError && (
          <ErrorState message={loadError} onRetry={loadProfile} />
        )}

        {!loading && !loadError && profile && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitProfile(false);
            }}
            className="space-y-6"
          >
            {profile.safety_warnings.length > 0 && (
              <Alert variant="warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Active Health & Safety Screening</AlertTitle>
                <AlertDescription>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {profile.safety_warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {saveError && (
              <Alert variant="destructive">
                <AlertDescription>{saveError}</AlertDescription>
              </Alert>
            )}

            {saveMessage && (
              <Alert variant="info">
                <CheckCircle2 className="h-4 w-4" />
                <AlertDescription>{saveMessage}</AlertDescription>
              </Alert>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Body Metrics & Goals</CardTitle>
                  <CardDescription>
                    Used to estimate safe baseline energy and hydration targets.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="dob">Date of Birth</Label>
                    <Input
                      id="dob"
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gender">Gender (optional)</Label>
                    <Select
                      value={gender}
                      onValueChange={(v) => setGender(v as GenderOption)}
                    >
                      <SelectTrigger id="gender">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="male">Male</SelectItem>
                        <SelectItem value="female">Female</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                        <SelectItem value="prefer_not_to_say">
                          Prefer not to say
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="height">Height (cm)</Label>
                    <Input
                      id="height"
                      type="number"
                      step="0.5"
                      min={90}
                      max={250}
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="weight">Current Weight (kg)</Label>
                    <Input
                      id="weight"
                      type="number"
                      step="0.1"
                      min={25}
                      max={350}
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="targetWeight">Target Weight (kg)</Label>
                    <Input
                      id="targetWeight"
                      type="number"
                      step="0.1"
                      min={25}
                      max={350}
                      value={targetWeightKg}
                      onChange={(e) => setTargetWeightKg(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="goal">Fitness Goal</Label>
                    <Select
                      value={fitnessGoal}
                      onValueChange={(v) => setFitnessGoal(v as FitnessGoal)}
                    >
                      <SelectTrigger id="goal">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fat_loss">Fat Loss</SelectItem>
                        <SelectItem value="muscle_gain">Muscle Gain</SelectItem>
                        <SelectItem value="maintenance">Maintenance</SelectItem>
                        <SelectItem value="endurance">Endurance</SelectItem>
                        <SelectItem value="general_fitness">
                          General Fitness
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="activity">Activity Level</Label>
                    <Select
                      value={activityLevel}
                      onValueChange={(v) => setActivityLevel(v as ActivityLevel)}
                    >
                      <SelectTrigger id="activity">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="sedentary">
                          Sedentary (desk job, minimal movement)
                        </SelectItem>
                        <SelectItem value="light">
                          Light (1-2 light sessions/week)
                        </SelectItem>
                        <SelectItem value="moderate">
                          Moderate (3-4 workouts/week)
                        </SelectItem>
                        <SelectItem value="active">
                          Active (5+ workouts/week)
                        </SelectItem>
                        <SelectItem value="very_active">
                          Very Active (athlete / physical labor)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Nutrition, Allergies & Conditions</CardTitle>
                  <CardDescription>
                    Excluded ingredients and health screening flags.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="dietPref">Dietary Preference</Label>
                    <Select
                      value={dietaryPreference}
                      onValueChange={(v) =>
                        setDietaryPreference(v as DietaryPreference)
                      }
                    >
                      <SelectTrigger id="dietPref">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="indian_vegetarian">
                          Indian Vegetarian
                        </SelectItem>
                        <SelectItem value="indian_non_vegetarian">
                          Indian Non-Vegetarian
                        </SelectItem>
                        <SelectItem value="eggetarian">Eggetarian</SelectItem>
                        <SelectItem value="vegan">Vegan</SelectItem>
                        <SelectItem value="jain_vegetarian">
                          Jain Vegetarian
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="allergies">
                      Food Allergies (comma-separated)
                    </Label>
                    <Input
                      id="allergies"
                      placeholder="e.g., peanuts, dairy, shellfish"
                      value={allergiesText}
                      onChange={(e) => setAllergiesText(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="conditions">
                      Health Conditions (comma-separated)
                    </Label>
                    <Input
                      id="conditions"
                      placeholder="e.g., PCOS, hypertension, thyroid"
                      value={conditionsText}
                      onChange={(e) => setConditionsText(e.target.value)}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="calTarget">Calorie Target</Label>
                      <Input
                        id="calTarget"
                        type="number"
                        min={1200}
                        max={5000}
                        value={calorieTarget}
                        onChange={(e) => setCalorieTarget(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="waterTarget">Water Target (ml)</Label>
                      <Input
                        id="waterTarget"
                        type="number"
                        min={500}
                        max={8000}
                        value={waterTarget}
                        onChange={(e) => setWaterTarget(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="stepsTarget">Steps Target</Label>
                      <Input
                        id="stepsTarget"
                        type="number"
                        min={1000}
                        max={40000}
                        value={stepsTarget}
                        onChange={(e) => setStepsTarget(e.target.value)}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Workout Preferences & Injury Screening</CardTitle>
                  <CardDescription>
                    Injuries and movement limitations automatically trigger
                    exercise safety checks and alternatives.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="workoutLoc">Workout Preference</Label>
                    <Select
                      value={workoutPreference}
                      onValueChange={(v) =>
                        setWorkoutPreference(v as WorkoutPreference)
                      }
                    >
                      <SelectTrigger id="workoutLoc">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="home">Home (minimal gear)</SelectItem>
                        <SelectItem value="gym">Commercial Gym</SelectItem>
                        <SelectItem value="hybrid">Hybrid (Home + Gym)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="workoutLevel">Experience Level</Label>
                    <Select
                      value={workoutLevel}
                      onValueChange={(v) => setWorkoutLevel(v as WorkoutLevel)}
                    >
                      <SelectTrigger id="workoutLevel">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="beginner">Beginner</SelectItem>
                        <SelectItem value="intermediate">
                          Intermediate
                        </SelectItem>
                        <SelectItem value="advanced">Advanced</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="injuries">
                      Injuries (comma-separated)
                    </Label>
                    <Input
                      id="injuries"
                      placeholder="e.g., knee, lower back, shoulder"
                      value={injuriesText}
                      onChange={(e) => setInjuriesText(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-3">
                    <Label htmlFor="limitations">
                      Additional Exercise Limitations
                    </Label>
                    <Textarea
                      id="limitations"
                      placeholder="Describe movements to avoid (e.g., no high-impact jumping, avoid overhead pressing)"
                      value={limitations}
                      onChange={(e) => setLimitations(e.target.value)}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving} size="lg">
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save profile settings
              </Button>
            </div>
          </form>
        )}

        {!loading && !loadError && profile && (
          <Card className="border-border/80">
            <CardHeader>
              <CardTitle>Data Export &amp; Account Management</CardTitle>
              <CardDescription>
                Download a complete copy of your wellness records or permanently
                remove your account and associated data.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
              <Button
                type="button"
                variant="outline"
                disabled={exporting}
                onClick={async () => {
                  setExporting(true);
                  setSaveError(null);
                  try {
                    const data = await accountApi.exportData();
                    const blob = new Blob([JSON.stringify(data, null, 2)], {
                      type: "application/json",
                    });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = "vitalpulse-export.json";
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                    URL.revokeObjectURL(url);
                  } catch (err) {
                    setSaveError(
                      err instanceof ApiError
                        ? err.message
                        : "Failed to export account data."
                    );
                  } finally {
                    setExporting(false);
                  }
                }}
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Download My Data (JSON)
              </Button>

              <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                <DialogTrigger asChild>
                  <Button type="button" variant="destructive">
                    <Trash2 className="h-4 w-4" />
                    Delete Account
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Permanently delete account</DialogTitle>
                    <DialogDescription>
                      This removes your profile, health logs, meal logs, workout
                      history, habits, plans, and chat history permanently.
                    </DialogDescription>
                  </DialogHeader>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setDeleteError(null);
                      if (deleteConfirm.trim().toUpperCase() !== "DELETE") {
                        setDeleteError('Please type "DELETE" to confirm.');
                        return;
                      }
                      setDeleting(true);
                      try {
                        await accountApi.deleteAccount({
                          password: deletePassword,
                          confirmation: "DELETE",
                        });
                        setDeleteOpen(false);
                        await logout();
                      } catch (err) {
                        setDeleteError(
                          err instanceof ApiError
                            ? err.message
                            : "Could not delete account."
                        );
                      } finally {
                        setDeleting(false);
                      }
                    }}
                    className="space-y-4"
                  >
                    {deleteError && (
                      <Alert variant="destructive">
                        <AlertDescription>{deleteError}</AlertDescription>
                      </Alert>
                    )}
                    <div className="space-y-1.5">
                      <Label htmlFor="delPass">Confirm Password</Label>
                      <Input
                        id="delPass"
                        type="password"
                        required
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="delConfirm">
                        Type DELETE to confirm
                      </Label>
                      <Input
                        id="delConfirm"
                        required
                        placeholder="DELETE"
                        value={deleteConfirm}
                        onChange={(e) => setDeleteConfirm(e.target.value)}
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setDeleteOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="destructive"
                        disabled={deleting}
                      >
                        {deleting && (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        )}
                        Permanently Delete
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </CardContent>
          </Card>
        )}
      </div>
    </ProtectedShell>
  );
}
