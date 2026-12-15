"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Coffee,
  Dumbbell,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ProtectedShell } from "@/components/layout/protected-shell";
import { ApiError, profileApi, trackerApi, workoutApi } from "@/lib/api-client";
import type {
  SavedWorkoutPlan,
  WorkoutDayPlan,
  WorkoutLevel,
  WorkoutLocation,
} from "@/types/api";
import { formatDateShort } from "@/lib/utils";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  EmptyState,
  ErrorState,
  PageSkeleton,
} from "@/components/common/state-views";

export default function WorkoutPlannerPage() {
  const [plans, setPlans] = useState<SavedWorkoutPlan[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [location, setLocation] = useState<WorkoutLocation>("home");
  const [level, setLevel] = useState<WorkoutLevel>("beginner");
  const [daysPerWeek, setDaysPerWeek] = useState("4");
  const [focusNotes, setFocusNotes] = useState("");
  const [generating, setGenerating] = useState(false);
  const [loggingDay, setLoggingDay] = useState<string | null>(null);
  const [logSuccess, setLogSuccess] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [planList, prof] = await Promise.all([
        workoutApi.listPlans(),
        profileApi.get(),
      ]);
      setPlans(planList);
      if (planList.length > 0) {
        setSelectedId(planList[0].id);
      }
      setLocation(prof.workout_preference);
      setLevel(prof.workout_level);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load workout plans."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([workoutApi.listPlans(), profileApi.get()])
      .then(([planList, prof]) => {
        if (!active) return;
        setPlans(planList);
        if (planList.length > 0) {
          setSelectedId(planList[0].id);
        }
        setLocation(prof.workout_preference);
        setLevel(prof.workout_level);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load workout plans."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setGenError(null);
    try {
      const created = await workoutApi.generate({
        location,
        level,
        days_per_week: Number(daysPerWeek) || 4,
        focus_notes: focusNotes.trim() || null,
      });
      setPlans((prev) => [created, ...prev]);
      setSelectedId(created.id);
    } catch (err) {
      setGenError(
        err instanceof ApiError
          ? err.message
          : "Could not generate workout plan."
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await workoutApi.deletePlan(id);
      setPlans((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (selectedId === id) {
          setSelectedId(next[0]?.id ?? null);
        }
        return next;
      });
    } catch (err) {
      setGenError(
        err instanceof ApiError ? err.message : "Could not delete workout plan."
      );
    }
  }

  async function handleLogWorkoutDay(planTitle: string, day: WorkoutDayPlan) {
    setLoggingDay(day.day_label);
    setLogSuccess(null);
    setGenError(null);
    try {
      const exerciseList = day.exercises
        .map((e) => `${e.name} (${e.sets}x${e.reps})`)
        .join(", ");
      await trackerApi.createWorkout({
        workout_date: new Date().toISOString().slice(0, 10),
        title: `${day.focus} (${day.day_label})`,
        workout_type: "strength",
        duration_minutes: Math.max(20, day.exercises.length * 8 + 10),
        calories_burned: Math.max(120, day.exercises.length * 45),
        intensity: "moderate",
        notes: exerciseList
          ? `From plan "${planTitle}": ${exerciseList}`
          : `From plan "${planTitle}"`,
      });
      setLogSuccess(
        `Logged "${day.focus}" to your Workout History for today.`
      );
    } catch (err) {
      setGenError(
        err instanceof ApiError ? err.message : "Could not log workout session."
      );
    } finally {
      setLoggingDay(null);
    }
  }

  const activePlan = plans.find((p) => p.id === selectedId) ?? plans[0] ?? null;

  return (
    <ProtectedShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            AI Workout Planner
          </h1>
          <p className="text-sm text-muted-foreground">
            Weekly home or gym training schedules with sets, reps, rest
            periods, rest days, and injury-aware alternatives.
          </p>
        </div>

        {loading && <PageSkeleton />}
        {!loading && error && (
          <ErrorState message={error} onRetry={loadData} />
        )}

        {!loading && !error && (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Generate Weekly Schedule</CardTitle>
                <CardDescription>
                  Injuries and exercise limitations saved in your Profile are
                  automatically screened.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleGenerate}
                  className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="location">Environment</Label>
                    <Select
                      value={location}
                      onValueChange={(v) => setLocation(v as WorkoutLocation)}
                    >
                      <SelectTrigger id="location">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="home">Home</SelectItem>
                        <SelectItem value="gym">Gym</SelectItem>
                        <SelectItem value="hybrid">Hybrid</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="level">Level</Label>
                    <Select
                      value={level}
                      onValueChange={(v) => setLevel(v as WorkoutLevel)}
                    >
                      <SelectTrigger id="level">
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
                    <Label htmlFor="daysPerWeek">Training Days / Week</Label>
                    <Select
                      value={daysPerWeek}
                      onValueChange={setDaysPerWeek}
                    >
                      <SelectTrigger id="daysPerWeek">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="3">3 Days / Week</SelectItem>
                        <SelectItem value="4">4 Days / Week</SelectItem>
                        <SelectItem value="5">5 Days / Week</SelectItem>
                        <SelectItem value="6">6 Days / Week</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="focusNotes">Focus / Equipment</Label>
                    <Input
                      id="focusNotes"
                      placeholder="e.g., dumbbells only, mobility focus"
                      value={focusNotes}
                      onChange={(e) => setFocusNotes(e.target.value)}
                    />
                  </div>

                  <div className="flex items-end">
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={generating}
                    >
                      {generating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      {generating ? "Generating..." : "Generate Schedule"}
                    </Button>
                  </div>
                </form>

                {genError && (
                  <Alert variant="destructive" className="mt-4">
                    <AlertDescription>{genError}</AlertDescription>
                  </Alert>
                )}
                {logSuccess && (
                  <Alert variant="info" className="mt-4">
                    <CheckCircle2 className="h-4 w-4" />
                    <AlertDescription>{logSuccess}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            {plans.length === 0 ? (
              <EmptyState
                icon={Dumbbell}
                title="No workout plans yet"
                description="Select your training environment, experience level, and weekly frequency above to build a structured program."
              />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  {plans.map((p) => (
                    <div key={p.id} className="flex items-center gap-1">
                      <Button
                        variant={
                          activePlan?.id === p.id ? "default" : "outline"
                        }
                        size="sm"
                        onClick={() => setSelectedId(p.id)}
                      >
                        {p.title} ({formatDateShort(p.created_at)})
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${p.title}`}
                        onClick={() => handleDelete(p.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>

                {activePlan && (
                  <div className="space-y-4">
                    {activePlan.safety_warnings.length > 0 && (
                      <Alert variant="warning">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>Injury & Exercise Safety Flags</AlertTitle>
                        <AlertDescription>
                          <ul className="mt-1 list-disc space-y-1 pl-4">
                            {activePlan.safety_warnings.map((w) => (
                              <li key={w}>{w}</li>
                            ))}
                          </ul>
                        </AlertDescription>
                      </Alert>
                    )}

                    <Card>
                      <CardHeader>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <CardTitle>{activePlan.plan_data.title}</CardTitle>
                            <CardDescription>
                              {activePlan.plan_data.summary}
                            </CardDescription>
                          </div>
                          <div className="flex gap-2">
                            <Badge variant="default">
                              {activePlan.location.toUpperCase()}
                            </Badge>
                            <Badge variant="secondary">
                              {activePlan.level} · {activePlan.days_per_week}{" "}
                              days/wk
                            </Badge>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {activePlan.plan_data.schedule.map((day) => (
                          <Card
                            key={day.day_label}
                            className={
                              day.is_rest_day ? "bg-secondary/35" : "bg-card"
                            }
                          >
                            <CardHeader className="pb-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <CardTitle className="text-sm">
                                  {day.day_label} — {day.focus}
                                </CardTitle>
                                <div className="flex items-center gap-2">
                                  <Badge
                                    variant={
                                      day.is_rest_day ? "secondary" : "success"
                                    }
                                  >
                                    {day.is_rest_day ? (
                                      <>
                                        <Coffee className="h-3 w-3" />
                                        Rest / Recovery
                                      </>
                                    ) : (
                                      `${day.exercises.length} Exercises`
                                    )}
                                  </Badge>
                                  {!day.is_rest_day && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-2.5 text-xs"
                                      disabled={loggingDay === day.day_label}
                                      onClick={() =>
                                        handleLogWorkoutDay(
                                          activePlan.plan_data.title,
                                          day
                                        )
                                      }
                                    >
                                      {loggingDay === day.day_label ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Plus className="h-3 w-3" />
                                      )}
                                      Log session
                                    </Button>
                                  )}
                                </div>
                              </div>
                              <CardDescription>
                                Warm-up: {day.warmup}
                              </CardDescription>
                            </CardHeader>

                            <CardContent className="space-y-3">
                              {!day.is_rest_day && day.exercises.length > 0 && (
                                <div className="grid gap-3 md:grid-cols-2">
                                  {day.exercises.map((ex, i) => (
                                    <div
                                      key={`${ex.name}-${i}`}
                                      className="rounded-lg border border-border/70 p-3 text-xs"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <p className="font-semibold text-sm text-foreground">
                                          {ex.name}
                                        </p>
                                        <span className="font-mono text-[11px] text-primary">
                                          {ex.sets} × {ex.reps} ·{" "}
                                          {ex.rest_seconds}s rest
                                        </span>
                                      </div>
                                      <p className="mt-1 text-muted-foreground leading-relaxed">
                                        {ex.description}
                                      </p>
                                      {ex.alternatives.length > 0 && (
                                        <p className="mt-2 text-[11px] text-muted-foreground">
                                          <span className="font-medium text-foreground">
                                            Alternatives:
                                          </span>{" "}
                                          {ex.alternatives.join(", ")}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                                <span>Cooldown: {day.cooldown}</span>
                                {day.safety_notes && (
                                  <span className="text-amber-600 dark:text-amber-400">
                                    Note: {day.safety_notes}
                                  </span>
                                )}
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </CardContent>
                    </Card>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </ProtectedShell>
  );
}
