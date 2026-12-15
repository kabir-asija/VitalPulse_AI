"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Flame,
  Loader2,
  Plus,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { ProtectedShell } from "@/components/layout/protected-shell";
import { ApiError, habitsApi, reportsApi } from "@/lib/api-client";
import type {
  Habit,
  HabitCategory,
  WeeklyProgressReport,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  EmptyState,
  ErrorState,
  PageSkeleton,
} from "@/components/common/state-views";

export default function HabitsAndReportsPage() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [report, setReport] = useState<WeeklyProgressReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<HabitCategory>("wellness");
  const [targetPerWeek, setTargetPerWeek] = useState("7");
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hList, wReport] = await Promise.all([
        habitsApi.list(),
        reportsApi.weekly(),
      ]);
      setHabits(hList);
      setReport(wReport);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load habits and weekly report."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([habitsApi.list(), reportsApi.weekly()])
      .then(([hList, wReport]) => {
        if (!active) return;
        setHabits(hList);
        setReport(wReport);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load habits and weekly report."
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

  async function handleCreateHabit(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 2) return;
    setCreating(true);
    setActionError(null);
    try {
      const created = await habitsApi.create({
        title: title.trim(),
        category,
        target_per_week: Number(targetPerWeek) || 7,
      });
      setHabits((prev) => [created, ...prev]);
      setTitle("");
      const updatedReport = await reportsApi.weekly();
      setReport(updatedReport);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not create habit."
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(habit: Habit) {
    setActionError(null);
    try {
      const updated = await habitsApi.toggle(habit.id, {
        completed: !habit.completed_today,
      });
      setHabits((prev) =>
        prev.map((item) => (item.id === habit.id ? updated : item))
      );
      const updatedReport = await reportsApi.weekly();
      setReport(updatedReport);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not update habit."
      );
    }
  }

  async function handleDelete(habitId: string) {
    setActionError(null);
    try {
      await habitsApi.delete(habitId);
      setHabits((prev) => prev.filter((item) => item.id !== habitId));
      const updatedReport = await reportsApi.weekly();
      setReport(updatedReport);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not delete habit."
      );
    }
  }

  return (
    <ProtectedShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Habits & Weekly Progress Report
          </h1>
          <p className="text-sm text-muted-foreground">
            Build daily wellness streaks and review your persistent 7-day
            progress summary.
          </p>
        </div>

        {loading && <PageSkeleton />}
        {!loading && error && (
          <ErrorState message={error} onRetry={loadAll} />
        )}

        {!loading && !error && (
          <>
            {actionError && (
              <Alert variant="destructive">
                <AlertDescription>{actionError}</AlertDescription>
              </Alert>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Daily Habit Tracker</CardTitle>
                  <CardDescription>
                    Add repeatable daily wellness habits and check them off
                    today.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <form
                    onSubmit={handleCreateHabit}
                    className="grid gap-3 sm:grid-cols-4"
                  >
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="habitTitle">Habit</Label>
                      <Input
                        id="habitTitle"
                        required
                        minLength={2}
                        placeholder="e.g., 2.5L water, 15m walk after dinner"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="habitCat">Category</Label>
                      <Select
                        value={category}
                        onValueChange={(v) => setCategory(v as HabitCategory)}
                      >
                        <SelectTrigger id="habitCat">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="wellness">Wellness</SelectItem>
                          <SelectItem value="nutrition">Nutrition</SelectItem>
                          <SelectItem value="hydration">Hydration</SelectItem>
                          <SelectItem value="fitness">Fitness</SelectItem>
                          <SelectItem value="sleep">Sleep</SelectItem>
                          <SelectItem value="mindfulness">
                            Mindfulness
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="habitTarget">Days/Wk</Label>
                      <Select
                        value={targetPerWeek}
                        onValueChange={setTargetPerWeek}
                      >
                        <SelectTrigger id="habitTarget">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[3, 4, 5, 6, 7].map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {n} / wk
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="sm:col-span-4">
                      <Button type="submit" size="sm" disabled={creating}>
                        {creating ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                        Add habit
                      </Button>
                    </div>
                  </form>

                  {habits.length === 0 ? (
                    <EmptyState
                      title="No habits added yet"
                      description="Create a simple daily habit above to start tracking your consistency and streaks."
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {habits.map((h) => {
                        const pct = Math.min(
                          100,
                          Math.round(
                            (h.completions_this_week /
                              Math.max(1, h.target_per_week)) *
                              100
                          )
                        );
                        return (
                          <div
                            key={h.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border/70 p-3"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggle(h)}
                              className="flex flex-1 items-start gap-3 text-left cursor-pointer"
                            >
                              {h.completed_today ? (
                                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                              ) : (
                                <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`text-sm font-medium ${
                                      h.completed_today
                                        ? "line-through text-muted-foreground"
                                        : "text-foreground"
                                    }`}
                                  >
                                    {h.title}
                                  </span>
                                  <Badge variant="secondary">
                                    {h.category}
                                  </Badge>
                                  <Badge variant="outline">
                                    <Flame className="h-3 w-3 text-amber-500" />
                                    {h.current_streak}d streak
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Progress value={pct} className="h-1.5" />
                                  <span className="text-[11px] tabular-nums text-muted-foreground">
                                    {h.completions_this_week}/
                                    {h.target_per_week} wk
                                  </span>
                                </div>
                              </div>
                            </button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete ${h.title}`}
                              onClick={() => handleDelete(h.id)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {report && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-primary" />
                      Weekly Progress Report
                    </CardTitle>
                    <CardDescription>
                      {report.period_start} to {report.period_end} ·{" "}
                      {report.days_logged} day(s) logged
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg border border-border/70 p-3">
                        <p className="text-muted-foreground">Avg Calories</p>
                        <p className="mt-0.5 text-base font-semibold tabular-nums">
                          {report.avg_calories} / {report.calorie_target} kcal
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/70 p-3">
                        <p className="text-muted-foreground">Avg Water</p>
                        <p className="mt-0.5 text-base font-semibold tabular-nums">
                          {report.avg_water_ml} / {report.water_target_ml} ml
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/70 p-3">
                        <p className="text-muted-foreground">Avg Steps</p>
                        <p className="mt-0.5 text-base font-semibold tabular-nums">
                          {report.avg_steps.toLocaleString()} /{" "}
                          {report.steps_target.toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/70 p-3">
                        <p className="text-muted-foreground">
                          Habit Completion
                        </p>
                        <p className="mt-0.5 text-base font-semibold tabular-nums">
                          {report.habit_completion_rate_pct}% (
                          {report.active_habits_count} active)
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/70 p-3">
                        <p className="text-muted-foreground">
                          Workouts Completed
                        </p>
                        <p className="mt-0.5 text-base font-semibold tabular-nums">
                          {report.workouts_completed} (
                          {report.total_workout_minutes} min)
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/70 p-3">
                        <p className="text-muted-foreground">
                          Weight Trend / Sleep
                        </p>
                        <p className="mt-0.5 text-base font-semibold tabular-nums">
                          {report.weight_change_kg != null
                            ? `${report.weight_change_kg > 0 ? "+" : ""}${report.weight_change_kg} kg`
                            : "—"}{" "}
                          ·{" "}
                          {report.avg_sleep_hours != null
                            ? `${report.avg_sleep_hours}h`
                            : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg bg-secondary/50 p-3.5 text-xs">
                      <p className="font-semibold text-foreground">
                        Weekly Summary Highlights
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
                        {report.highlights.map((h) => (
                          <li key={h}>{h}</li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </>
        )}
      </div>
    </ProtectedShell>
  );
}
