"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Scale,
  Utensils,
} from "lucide-react";
import { ProtectedShell } from "@/components/layout/protected-shell";
import { ApiError, dashboardApi } from "@/lib/api-client";
import type { DashboardSummary } from "@/types/api";
import { formatDateShort } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  EmptyState,
  ErrorState,
  PageSkeleton,
} from "@/components/common/state-views";
import { WeeklyProgressCharts } from "@/components/dashboard/weekly-charts";

export default function DashboardPage() {
  const router = useRouter();
  const [range, setRange] = useState<"7d" | "30d">("7d");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (targetRange: "7d" | "30d") => {
    setLoading(true);
    setError(null);
    try {
      const data = await dashboardApi.summary(targetRange);
      setSummary(data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    dashboardApi
      .summary("7d")
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : "Unable to load dashboard."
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

  function handleRangeChange(nextRange: "7d" | "30d") {
    if (nextRange === range) return;
    setRange(nextRange);
    loadDashboard(nextRange);
  }

  const today = summary?.today;
  const stats = summary?.period_stats;
  const calPct = today
    ? Math.min(
        100,
        Math.round(
          (today.calories_consumed / Math.max(1, today.calorie_target)) * 100
        )
      )
    : 0;
  const waterPct = today
    ? Math.min(
        100,
        Math.round((today.water_ml / Math.max(1, today.water_target_ml)) * 100)
      )
    : 0;
  const stepsPct = today
    ? Math.min(
        100,
        Math.round((today.steps / Math.max(1, today.steps_target)) * 100)
      )
    : 0;

  return (
    <ProtectedShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Daily Overview
            </h1>
            <p className="text-sm text-muted-foreground">
              Track calories, macros, hydration, weight, sleep, and workout
              momentum.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
              <Button
                variant={range === "7d" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-3 text-xs"
                onClick={() => handleRangeChange("7d")}
              >
                Weekly (7d)
              </Button>
              <Button
                variant={range === "30d" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-3 text-xs"
                onClick={() => handleRangeChange("30d")}
              >
                Monthly (30d)
              </Button>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/tracker">
                <Activity className="h-4 w-4" />
                Log today
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/diet">
                <Utensils className="h-4 w-4" />
                AI Meal Plan
              </Link>
            </Button>
          </div>
        </div>

        {loading && <PageSkeleton />}
        {!loading && error && (
          <ErrorState
            message={error}
            onRetry={() => loadDashboard(range)}
          />
        )}

        {!loading && !error && summary && today && stats && (
          <>
            {summary.safety_warnings.length > 0 && (
              <Alert variant="warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Profile Safety Reminders</AlertTitle>
                <AlertDescription>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {summary.safety_warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    Calories Today
                  </CardTitle>
                  <Flame className="h-4 w-4 text-amber-500" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="text-2xl font-semibold tabular-nums">
                    {today.calories_consumed}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      / {today.calorie_target} kcal
                    </span>
                  </div>
                  <Progress value={calPct} />
                  <p className="text-xs text-muted-foreground">
                    {calPct}% of daily estimate
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    Water Intake
                  </CardTitle>
                  <Droplets className="h-4 w-4 text-sky-500" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="text-2xl font-semibold tabular-nums">
                    {today.water_ml}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      / {today.water_target_ml} ml
                    </span>
                  </div>
                  <Progress value={waterPct} indicatorClassName="bg-sky-500" />
                  <p className="text-xs text-muted-foreground">
                    {waterPct}% hydrated
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    Weight & Sleep
                  </CardTitle>
                  <Scale className="h-4 w-4 text-emerald-500" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="text-2xl font-semibold tabular-nums">
                    {today.current_weight_kg != null
                      ? `${today.current_weight_kg} kg`
                      : "—"}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Sleep today:{" "}
                    {today.sleep_hours != null ? `${today.sleep_hours} hrs` : "—"}
                    {today.target_weight_kg != null
                      ? ` · Target ${today.target_weight_kg} kg`
                      : ""}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    Daily Steps & Workouts
                  </CardTitle>
                  <Footprints className="h-4 w-4 text-indigo-500" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="text-2xl font-semibold tabular-nums">
                    {today.steps.toLocaleString()}
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}
                      steps
                    </span>
                  </div>
                  <Progress
                    value={stepsPct}
                    indicatorClassName="bg-indigo-500"
                  />
                  <p className="text-xs text-muted-foreground">
                    {today.workout_minutes_today} active workout min today
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Period Averages */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>
                  {range === "30d" ? "30-Day Monthly" : "7-Day Weekly"} Averages
                </CardTitle>
                <CardDescription>
                  Computed from {stats.days_logged} logged day(s) in the last{" "}
                  {stats.days} days
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-lg border border-border/70 p-3">
                  <p className="text-xs text-muted-foreground">Avg Calories</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {stats.avg_calories} kcal
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <p className="text-xs text-muted-foreground">Avg Protein</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {stats.avg_protein_g} g
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <p className="text-xs text-muted-foreground">Avg Steps</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {stats.avg_steps.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <p className="text-xs text-muted-foreground">
                    Workout Volume
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {stats.total_workout_minutes} min ({stats.workouts_count})
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <p className="text-xs text-muted-foreground">
                    Weight Change
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {stats.weight_change_kg != null
                      ? `${stats.weight_change_kg > 0 ? "+" : ""}${stats.weight_change_kg} kg`
                      : "—"}
                  </p>
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle>Macronutrients Today</CardTitle>
                  <CardDescription>
                    Logged protein, carbohydrates, and dietary fat
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between rounded-lg border border-border/70 p-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Protein</p>
                      <p className="text-lg font-semibold tabular-nums">
                        {today.protein_g} g
                      </p>
                    </div>
                    <Badge variant="success">Muscle repair</Badge>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-border/70 p-3">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Carbohydrates
                      </p>
                      <p className="text-lg font-semibold tabular-nums">
                        {today.carbs_g} g
                      </p>
                    </div>
                    <Badge variant="default">Primary energy</Badge>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-border/70 p-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Fats</p>
                      <p className="text-lg font-semibold tabular-nums">
                        {today.fat_g} g
                      </p>
                    </div>
                    <Badge variant="warning">Hormone & cell health</Badge>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Recent Meals</CardTitle>
                    <CardDescription>Latest logged food items</CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="/tracker">Log meal</Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  {summary.recent_meals.length === 0 ? (
                    <EmptyState
                      icon={Utensils}
                      title="No meals logged yet"
                      description="Record individual meals in Health Tracker to automatically roll up daily calories."
                      actionLabel="Log a meal"
                      onAction={() => router.push("/tracker")}
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {summary.recent_meals.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2"
                        >
                          <div>
                            <p className="text-sm font-medium">{m.food_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatDateShort(m.meal_date)} · {m.slot}
                            </p>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="text-sm font-semibold">
                              {m.calories} kcal
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              P {m.protein_g}g
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Recent Workouts</CardTitle>
                    <CardDescription>
                      Your latest training sessions
                    </CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="/tracker">View all</Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  {summary.recent_workouts.length === 0 ? (
                    <EmptyState
                      icon={Dumbbell}
                      title="No workouts logged yet"
                      description="Log your first home or gym session in the Health Tracker."
                      actionLabel="Log a workout"
                      onAction={() => router.push("/tracker")}
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {summary.recent_workouts.map((w) => (
                        <div
                          key={w.id}
                          className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2"
                        >
                          <div>
                            <p className="text-sm font-medium">{w.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatDateShort(w.workout_date)} ·{" "}
                              {w.workout_type}
                            </p>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="text-sm font-semibold">
                              {w.duration_minutes} min
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              ~{w.calories_burned} kcal
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <WeeklyProgressCharts
              trends={summary.weekly_trends}
              rangeLabel={range === "30d" ? "30-Day" : "7-Day"}
            />
          </>
        )}
      </div>
    </ProtectedShell>
  );
}
