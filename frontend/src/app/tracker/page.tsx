"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Droplets,
  Dumbbell,
  Loader2,
  Plus,
  Trash2,
  Utensils,
} from "lucide-react";
import {
  Line,
  LineChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ProtectedShell } from "@/components/layout/protected-shell";
import { ApiError, trackerApi } from "@/lib/api-client";
import type {
  DailyHealthLog,
  MealLog,
  MealSlot,
  WorkoutIntensity,
  WorkoutLog,
  WorkoutType,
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  EmptyState,
  ErrorState,
  PageSkeleton,
} from "@/components/common/state-views";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function TrackerPage() {
  const [dailyLogs, setDailyLogs] = useState<DailyHealthLog[]>([]);
  const [meals, setMeals] = useState<MealLog[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Daily log form state
  const [logDate, setLogDate] = useState(todayIso());
  const [weightKg, setWeightKg] = useState("");
  const [waterMl, setWaterMl] = useState("0");
  const [sleepHours, setSleepHours] = useState("");
  const [steps, setSteps] = useState("0");
  const [calories, setCalories] = useState("0");
  const [proteinG, setProteinG] = useState("0");
  const [carbsG, setCarbsG] = useState("0");
  const [fatG, setFatG] = useState("0");
  const [notes, setNotes] = useState("");
  const [savingDaily, setSavingDaily] = useState(false);
  const [dailyStatus, setDailyStatus] = useState<string | null>(null);

  // Workout form state
  const [wDate, setWDate] = useState(todayIso());
  const [wTitle, setWTitle] = useState("");
  const [wType, setWType] = useState<WorkoutType>("strength");
  const [wDuration, setWDuration] = useState("45");
  const [wCalories, setWCalories] = useState("250");
  const [wIntensity, setWIntensity] = useState<WorkoutIntensity>("moderate");
  const [wNotes, setWNotes] = useState("");
  const [savingWorkout, setSavingWorkout] = useState(false);

  // Meal form state
  const [mDate, setMDate] = useState(todayIso());
  const [mSlot, setMSlot] = useState<MealSlot>("lunch");
  const [mFood, setMFood] = useState("");
  const [mServing, setMServing] = useState("");
  const [mCalories, setMCalories] = useState("400");
  const [mProtein, setMProtein] = useState("20");
  const [mCarbs, setMCarbs] = useState("45");
  const [mFat, setMFat] = useState("12");
  const [mNotes, setMNotes] = useState("");
  const [savingMeal, setSavingMeal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const hydrateDateFields = useCallback(
    (targetDate: string, logs: DailyHealthLog[]) => {
      const match = logs.find((l) => l.log_date === targetDate);
      if (match) {
        setWeightKg(match.weight_kg != null ? String(match.weight_kg) : "");
        setWaterMl(String(match.water_ml));
        setSleepHours(
          match.sleep_hours != null ? String(match.sleep_hours) : ""
        );
        setSteps(String(match.steps));
        setCalories(String(match.calories_consumed));
        setProteinG(String(match.protein_g));
        setCarbsG(String(match.carbs_g));
        setFatG(String(match.fat_g));
        setNotes(match.notes || "");
      } else {
        setWeightKg("");
        setWaterMl("0");
        setSleepHours("");
        setSteps("0");
        setCalories("0");
        setProteinG("0");
        setCarbsG("0");
        setFatG("0");
        setNotes("");
      }
    },
    []
  );

  const loadTracker = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dLogs, mLogs, wLogs] = await Promise.all([
        trackerApi.listDaily(30),
        trackerApi.listMeals(30),
        trackerApi.listWorkouts(30),
      ]);
      setDailyLogs(dLogs);
      setMeals(mLogs);
      setWorkouts(wLogs);
      hydrateDateFields(logDate, dLogs);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load tracker logs."
      );
    } finally {
      setLoading(false);
    }
  }, [hydrateDateFields, logDate]);

  useEffect(() => {
    let active = true;
    Promise.all([
      trackerApi.listDaily(30),
      trackerApi.listMeals(30),
      trackerApi.listWorkouts(30),
    ])
      .then(([dLogs, mLogs, wLogs]) => {
        if (!active) return;
        setDailyLogs(dLogs);
        setMeals(mLogs);
        setWorkouts(wLogs);
        hydrateDateFields(todayIso(), dLogs);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load tracker logs."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hydrateDateFields]);

  async function handleSaveDaily(e: React.FormEvent) {
    e.preventDefault();
    setSavingDaily(true);
    setDailyStatus(null);
    setFormError(null);
    try {
      const saved = await trackerApi.upsertDaily({
        log_date: logDate,
        weight_kg: weightKg ? Number(weightKg) : null,
        water_ml: Number(waterMl) || 0,
        sleep_hours: sleepHours ? Number(sleepHours) : null,
        steps: Number(steps) || 0,
        calories_consumed: Number(calories) || 0,
        protein_g: Number(proteinG) || 0,
        carbs_g: Number(carbsG) || 0,
        fat_g: Number(fatG) || 0,
        notes: notes.trim() || null,
      });
      setDailyLogs((prev) => {
        const filtered = prev.filter((item) => item.log_date !== saved.log_date);
        return [saved, ...filtered].sort((a, b) =>
          b.log_date.localeCompare(a.log_date)
        );
      });
      setDailyStatus(`Saved health log for ${formatDateShort(saved.log_date)}.`);
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Failed to save daily log."
      );
    } finally {
      setSavingDaily(false);
    }
  }

  async function handleCreateWorkout(e: React.FormEvent) {
    e.preventDefault();
    setSavingWorkout(true);
    setFormError(null);
    try {
      const created = await trackerApi.createWorkout({
        workout_date: wDate,
        title: wTitle.trim(),
        workout_type: wType,
        duration_minutes: Number(wDuration) || 30,
        calories_burned: Number(wCalories) || 0,
        intensity: wIntensity,
        notes: wNotes.trim() || null,
      });
      setWorkouts((prev) => [created, ...prev]);
      setWTitle("");
      setWNotes("");
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Could not log workout."
      );
    } finally {
      setSavingWorkout(false);
    }
  }

  async function handleDeleteWorkout(id: string) {
    try {
      await trackerApi.deleteWorkout(id);
      setWorkouts((prev) => prev.filter((w) => w.id !== id));
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Could not delete workout."
      );
    }
  }

  async function handleCreateMeal(e: React.FormEvent) {
    e.preventDefault();
    setSavingMeal(true);
    setFormError(null);
    setDailyStatus(null);
    try {
      const created = await trackerApi.createMeal({
        meal_date: mDate,
        slot: mSlot,
        food_name: mFood.trim(),
        serving_size: mServing.trim() || null,
        calories: Number(mCalories) || 0,
        protein_g: Number(mProtein) || 0,
        carbs_g: Number(mCarbs) || 0,
        fat_g: Number(mFat) || 0,
        notes: mNotes.trim() || null,
        sync_daily_totals: true,
      });
      setMeals((prev) => [created, ...prev]);
      const freshDaily = await trackerApi.listDaily(30);
      setDailyLogs(freshDaily);
      if (mDate === logDate) {
        hydrateDateFields(logDate, freshDaily);
      }
      setMFood("");
      setMServing("");
      setMNotes("");
      setDailyStatus(
        `Logged "${created.food_name}" and updated ${formatDateShort(created.meal_date)} daily totals.`
      );
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Could not log meal."
      );
    } finally {
      setSavingMeal(false);
    }
  }

  async function handleDeleteMeal(meal: MealLog) {
    setFormError(null);
    try {
      await trackerApi.deleteMeal(meal.id);
      setMeals((prev) => prev.filter((m) => m.id !== meal.id));
      const freshDaily = await trackerApi.listDaily(30);
      setDailyLogs(freshDaily);
      if (meal.meal_date === logDate) {
        hydrateDateFields(logDate, freshDaily);
      }
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Could not delete meal."
      );
    }
  }

  const weightChartData = [...dailyLogs]
    .reverse()
    .filter((d) => d.weight_kg != null || d.sleep_hours != null)
    .map((d) => ({
      label: formatDateShort(d.log_date),
      weight_kg: d.weight_kg,
      sleep_hours: d.sleep_hours,
    }));

  return (
    <ProtectedShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Health Tracker
          </h1>
          <p className="text-sm text-muted-foreground">
            Log daily weight, hydration, sleep, steps, nutrition macros, and
            workouts.
          </p>
        </div>

        {loading && <PageSkeleton />}
        {!loading && error && (
          <ErrorState message={error} onRetry={loadTracker} />
        )}

        {!loading && !error && (
          <>
            {formError && (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}
            {dailyStatus && (
              <Alert variant="info">
                <CheckCircle2 className="h-4 w-4" />
                <AlertDescription>{dailyStatus}</AlertDescription>
              </Alert>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Daily Check-In</CardTitle>
                  <CardDescription>
                    Update metrics for any date. Quick-add water or edit
                    macros.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveDaily} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="logDate">Date</Label>
                        <Input
                          id="logDate"
                          type="date"
                          required
                          value={logDate}
                          onChange={(e) => {
                            const next = e.target.value;
                            setLogDate(next);
                            hydrateDateFields(next, dailyLogs);
                          }}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="weightKg">Weight (kg)</Label>
                        <Input
                          id="weightKg"
                          type="number"
                          step="0.1"
                          min={25}
                          max={350}
                          placeholder="72.4"
                          value={weightKg}
                          onChange={(e) => setWeightKg(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="waterMl">Water (ml)</Label>
                        <Input
                          id="waterMl"
                          type="number"
                          min={0}
                          max={15000}
                          value={waterMl}
                          onChange={(e) => setWaterMl(e.target.value)}
                        />
                        <div className="flex gap-1.5 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() =>
                              setWaterMl((v) => String((Number(v) || 0) + 250))
                            }
                          >
                            <Droplets className="h-3 w-3 text-sky-500" />
                            +250ml
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() =>
                              setWaterMl((v) => String((Number(v) || 0) + 500))
                            }
                          >
                            +500ml
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="sleepHours">Sleep (hours)</Label>
                        <Input
                          id="sleepHours"
                          type="number"
                          step="0.5"
                          min={0}
                          max={24}
                          placeholder="7.5"
                          value={sleepHours}
                          onChange={(e) => setSleepHours(e.target.value)}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="steps">Steps</Label>
                        <Input
                          id="steps"
                          type="number"
                          min={0}
                          max={150000}
                          value={steps}
                          onChange={(e) => setSteps(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="calories">Calories</Label>
                        <Input
                          id="calories"
                          type="number"
                          min={0}
                          max={15000}
                          value={calories}
                          onChange={(e) => setCalories(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="proteinG">Protein (g)</Label>
                        <Input
                          id="proteinG"
                          type="number"
                          step="0.5"
                          min={0}
                          max={600}
                          value={proteinG}
                          onChange={(e) => setProteinG(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="carbsG">Carbs (g)</Label>
                        <Input
                          id="carbsG"
                          type="number"
                          step="0.5"
                          min={0}
                          max={1200}
                          value={carbsG}
                          onChange={(e) => setCarbsG(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="fatG">Fat (g)</Label>
                        <Input
                          id="fatG"
                          type="number"
                          step="0.5"
                          min={0}
                          max={500}
                          value={fatG}
                          onChange={(e) => setFatG(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="dailyNotes">Daily Notes</Label>
                      <Textarea
                        id="dailyNotes"
                        placeholder="Energy level, hunger, recovery notes..."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>

                    <Button type="submit" disabled={savingDaily}>
                      {savingDaily && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      Save daily log
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Log Workout Session</CardTitle>
                  <CardDescription>
                    Record completed strength, cardio, yoga, or mobility
                    workouts.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateWorkout} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="wDate">Date</Label>
                        <Input
                          id="wDate"
                          type="date"
                          required
                          value={wDate}
                          onChange={(e) => setWDate(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="wType">Type</Label>
                        <Select
                          value={wType}
                          onValueChange={(v) => setWType(v as WorkoutType)}
                        >
                          <SelectTrigger id="wType">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="strength">Strength</SelectItem>
                            <SelectItem value="cardio">Cardio</SelectItem>
                            <SelectItem value="hiit">HIIT</SelectItem>
                            <SelectItem value="yoga">Yoga</SelectItem>
                            <SelectItem value="mobility">Mobility</SelectItem>
                            <SelectItem value="walk">Walk</SelectItem>
                            <SelectItem value="sports">Sports</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="wTitle">Session Title</Label>
                      <Input
                        id="wTitle"
                        required
                        minLength={2}
                        placeholder="e.g., Full Body Home Strength"
                        value={wTitle}
                        onChange={(e) => setWTitle(e.target.value)}
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="wDuration">Duration (min)</Label>
                        <Input
                          id="wDuration"
                          type="number"
                          required
                          min={1}
                          max={600}
                          value={wDuration}
                          onChange={(e) => setWDuration(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="wCalories">Est. Burned (kcal)</Label>
                        <Input
                          id="wCalories"
                          type="number"
                          min={0}
                          max={5000}
                          value={wCalories}
                          onChange={(e) => setWCalories(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="wIntensity">Intensity</Label>
                        <Select
                          value={wIntensity}
                          onValueChange={(v) =>
                            setWIntensity(v as WorkoutIntensity)
                          }
                        >
                          <SelectTrigger id="wIntensity">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="low">Low</SelectItem>
                            <SelectItem value="moderate">Moderate</SelectItem>
                            <SelectItem value="high">High</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="wNotes">Notes</Label>
                      <Textarea
                        id="wNotes"
                        placeholder="Sets, weights used, or how joints felt..."
                        value={wNotes}
                        onChange={(e) => setWNotes(e.target.value)}
                      />
                    </div>

                    <Button type="submit" disabled={savingWorkout}>
                      {savingWorkout ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      Add workout
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Log Individual Meal</CardTitle>
                <CardDescription>
                  Log Indian or home-cooked meals and automatically update your
                  daily calorie and macro totals.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleCreateMeal}
                  className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="mDate">Date</Label>
                    <Input
                      id="mDate"
                      type="date"
                      required
                      value={mDate}
                      onChange={(e) => setMDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mSlot">Meal Slot</Label>
                    <Select
                      value={mSlot}
                      onValueChange={(v) => setMSlot(v as MealSlot)}
                    >
                      <SelectTrigger id="mSlot">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="breakfast">Breakfast</SelectItem>
                        <SelectItem value="lunch">Lunch</SelectItem>
                        <SelectItem value="snacks">Snacks</SelectItem>
                        <SelectItem value="dinner">Dinner</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mFood">Food / Dish</Label>
                    <Input
                      id="mFood"
                      required
                      minLength={2}
                      placeholder="e.g., Dal Tadka + 2 Phulkas"
                      value={mFood}
                      onChange={(e) => setMFood(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mServing">Serving Size</Label>
                    <Input
                      id="mServing"
                      placeholder="e.g., 1 bowl + 2 rotis"
                      value={mServing}
                      onChange={(e) => setMServing(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mCalories">Calories (kcal)</Label>
                    <Input
                      id="mCalories"
                      type="number"
                      required
                      min={0}
                      max={5000}
                      value={mCalories}
                      onChange={(e) => setMCalories(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mProtein">Protein (g)</Label>
                    <Input
                      id="mProtein"
                      type="number"
                      step="0.5"
                      min={0}
                      max={300}
                      value={mProtein}
                      onChange={(e) => setMProtein(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mCarbs">Carbs (g)</Label>
                    <Input
                      id="mCarbs"
                      type="number"
                      step="0.5"
                      min={0}
                      max={500}
                      value={mCarbs}
                      onChange={(e) => setMCarbs(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mFat">Fat (g)</Label>
                    <Input
                      id="mFat"
                      type="number"
                      step="0.5"
                      min={0}
                      max={300}
                      value={mFat}
                      onChange={(e) => setMFat(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                    <Label htmlFor="mNotes">Notes</Label>
                    <Input
                      id="mNotes"
                      placeholder="Optional cooking oil or satiety notes"
                      value={mNotes}
                      onChange={(e) => setMNotes(e.target.value)}
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={savingMeal}
                    >
                      {savingMeal ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      Log meal
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Weight & Sleep Progress</CardTitle>
                <CardDescription>
                  30-day trend of logged body weight (kg) and sleep (hours)
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {weightChartData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                    Add weight or sleep entries above to view your progress chart.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={weightChartData}
                      margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--border)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--card)",
                          borderColor: "var(--border)",
                          borderRadius: "0.75rem",
                          fontSize: "12px",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="weight_kg"
                        name="Weight (kg)"
                        stroke="var(--chart-1)"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey="sleep_hours"
                        name="Sleep (hrs)"
                        stroke="var(--chart-4)"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        connectNulls
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Workout History (Last 30 Days)</CardTitle>
                <CardDescription>
                  All recorded sessions scoped to your account
                </CardDescription>
              </CardHeader>
              <CardContent>
                {workouts.length === 0 ? (
                  <EmptyState
                    icon={Dumbbell}
                    title="No workouts recorded"
                    description="Use the workout form above to log your first session."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {workouts.map((w) => (
                      <div
                        key={w.id}
                        className="flex flex-col gap-2 rounded-lg border border-border/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="text-sm font-medium">{w.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatDateShort(w.workout_date)} · {w.workout_type}{" "}
                            · {w.duration_minutes} min · ~{w.calories_burned}{" "}
                            kcal · {w.intensity} intensity
                          </p>
                          {w.notes && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {w.notes}
                            </p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${w.title}`}
                          onClick={() => handleDeleteWorkout(w.id)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Meal History (Last 30 Days)</CardTitle>
                <CardDescription>
                  Individual meals logged to your account (deleting a meal
                  adjusts that day&apos;s totals)
                </CardDescription>
              </CardHeader>
              <CardContent>
                {meals.length === 0 ? (
                  <EmptyState
                    icon={Utensils}
                    title="No meals recorded"
                    description="Log a meal above or one-click log from the AI Diet Planner."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {meals.map((m) => (
                      <div
                        key={m.id}
                        className="flex flex-col gap-2 rounded-lg border border-border/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="text-sm font-medium">{m.food_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatDateShort(m.meal_date)} ·{" "}
                            {m.slot.toUpperCase()}
                            {m.serving_size ? ` · ${m.serving_size}` : ""} ·{" "}
                            {m.calories} kcal (P {m.protein_g}g · C {m.carbs_g}g
                            · F {m.fat_g}g)
                          </p>
                          {m.notes && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {m.notes}
                            </p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${m.food_name}`}
                          onClick={() => handleDeleteMeal(m)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </ProtectedShell>
  );
}
