"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Loader2,
  Plus,
  RefreshCw,
  ShoppingBasket,
  Sparkles,
  Trash2,
  Utensils,
} from "lucide-react";
import { ProtectedShell } from "@/components/layout/protected-shell";
import { ApiError, dietApi, profileApi, trackerApi } from "@/lib/api-client";
import type { DietaryPreference, MealEntry, SavedMealPlan } from "@/types/api";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  EmptyState,
  ErrorState,
  PageSkeleton,
} from "@/components/common/state-views";

export default function DietPlannerPage() {
  const [plans, setPlans] = useState<SavedMealPlan[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [scope, setScope] = useState<"daily" | "weekly">("daily");
  const [dietType, setDietType] =
    useState<DietaryPreference>("indian_vegetarian");
  const [targetCalories, setTargetCalories] = useState("2000");
  const [cuisineNotes, setCuisineNotes] = useState("");
  const [generating, setGenerating] = useState(false);
  const [swappingKey, setSwappingKey] = useState<string | null>(null);
  const [loggingKey, setLoggingKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [planList, prof] = await Promise.all([
        dietApi.listPlans(),
        profileApi.get(),
      ]);
      setPlans(planList);
      if (planList.length > 0) {
        setSelectedId(planList[0].id);
      }
      setDietType(prof.dietary_preference);
      setTargetCalories(String(prof.daily_calorie_target));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load meal plans."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([dietApi.listPlans(), profileApi.get()])
      .then(([planList, prof]) => {
        if (!active) return;
        setPlans(planList);
        if (planList.length > 0) {
          setSelectedId(planList[0].id);
        }
        setDietType(prof.dietary_preference);
        setTargetCalories(String(prof.daily_calorie_target));
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : "Failed to load meal plans."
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
      const created = await dietApi.generate({
        plan_scope: scope,
        diet_type: dietType,
        target_calories: Number(targetCalories) || 2000,
        cuisine_notes: cuisineNotes.trim() || null,
      });
      setPlans((prev) => [created, ...prev]);
      setSelectedId(created.id);
    } catch (err) {
      setGenError(
        err instanceof ApiError
          ? err.message
          : "Could not generate meal plan."
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await dietApi.deletePlan(id);
      setPlans((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (selectedId === id) {
          setSelectedId(next[0]?.id ?? null);
        }
        return next;
      });
    } catch (err) {
      setGenError(
        err instanceof ApiError ? err.message : "Could not delete meal plan."
      );
    }
  }

  async function handleSwapMeal(
    planId: string,
    dayLabel: string,
    meal: MealEntry
  ) {
    const key = `${dayLabel}:${meal.slot}`;
    setSwappingKey(key);
    setGenError(null);
    setStatusMessage(null);
    try {
      const updated = await dietApi.regenerateMeal(planId, {
        day_label: dayLabel,
        slot: meal.slot,
        reason: `Replace ${meal.name} with a different Indian option`,
      });
      setPlans((prev) => prev.map((p) => (p.id === planId ? updated : p)));
      setStatusMessage(`Updated ${meal.slot} in ${dayLabel}.`);
    } catch (err) {
      setGenError(
        err instanceof ApiError ? err.message : "Could not swap meal."
      );
    } finally {
      setSwappingKey(null);
    }
  }

  async function handleLogMealToTracker(dayLabel: string, meal: MealEntry) {
    const key = `${dayLabel}:${meal.slot}`;
    setLoggingKey(key);
    setGenError(null);
    setStatusMessage(null);
    try {
      await trackerApi.createMeal({
        meal_date: new Date().toISOString().slice(0, 10),
        slot: meal.slot,
        food_name: meal.name,
        serving_size: meal.serving_size,
        calories: meal.calories,
        protein_g: meal.protein_g,
        carbs_g: meal.carbs_g,
        fat_g: meal.fat_g,
        notes: `Logged from AI plan (${dayLabel})`,
        sync_daily_totals: true,
      });
      setStatusMessage(`Logged "${meal.name}" to today's Health Tracker.`);
    } catch (err) {
      setGenError(
        err instanceof ApiError ? err.message : "Could not log meal."
      );
    } finally {
      setLoggingKey(null);
    }
  }

  const activePlan = plans.find((p) => p.id === selectedId) ?? plans[0] ?? null;

  return (
    <ProtectedShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            AI Indian Diet Planner
          </h1>
          <p className="text-sm text-muted-foreground">
            Personalized daily and weekly Indian vegetarian & non-vegetarian
            meal plans with recipes, substitutions, and grocery lists.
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
                <CardTitle>Generate Meal Plan</CardTitle>
                <CardDescription>
                  Allergies and calorie safety floors from your Profile are
                  enforced automatically.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleGenerate}
                  className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="scope">Plan Scope</Label>
                    <Select
                      value={scope}
                      onValueChange={(v) => setScope(v as "daily" | "weekly")}
                    >
                      <SelectTrigger id="scope">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Daily Plan</SelectItem>
                        <SelectItem value="weekly">
                          Weekly (7-Day) Plan
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="dietType">Diet Preference</Label>
                    <Select
                      value={dietType}
                      onValueChange={(v) =>
                        setDietType(v as DietaryPreference)
                      }
                    >
                      <SelectTrigger id="dietType">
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
                    <Label htmlFor="targetCals">Target Calories</Label>
                    <Input
                      id="targetCals"
                      type="number"
                      min={1200}
                      max={4500}
                      value={targetCalories}
                      onChange={(e) => setTargetCalories(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cuisineNotes">Preferences / Notes</Label>
                    <Input
                      id="cuisineNotes"
                      placeholder="e.g., South Indian breakfast, high protein"
                      value={cuisineNotes}
                      onChange={(e) => setCuisineNotes(e.target.value)}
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
                      {generating ? "Generating..." : "Generate Plan"}
                    </Button>
                  </div>
                </form>

                {genError && (
                  <Alert variant="destructive" className="mt-4">
                    <AlertDescription>{genError}</AlertDescription>
                  </Alert>
                )}
                {statusMessage && (
                  <Alert variant="info" className="mt-4">
                    <CheckCircle2 className="h-4 w-4" />
                    <AlertDescription>{statusMessage}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            {plans.length === 0 ? (
              <EmptyState
                icon={Utensils}
                title="No meal plans generated yet"
                description="Choose your diet preference and calorie target above to generate an Indian meal plan with recipes and a grocery list."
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
                        <AlertTitle>Nutrition & Allergy Screening</AlertTitle>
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
                          <div className="flex flex-wrap gap-2">
                            <Badge variant="default">
                              {activePlan.plan_scope.toUpperCase()}
                            </Badge>
                            <Badge variant="secondary">
                              ~{activePlan.target_calories} kcal/day est.
                            </Badge>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <p className="mb-4 text-xs text-muted-foreground">
                          {activePlan.plan_data.calculation_note}
                        </p>

                        <Tabs
                          defaultValue={
                            activePlan.plan_data.days[0]?.day_label || "Day 1"
                          }
                        >
                          <TabsList className="flex h-auto flex-wrap justify-start">
                            {activePlan.plan_data.days.map((day) => (
                              <TabsTrigger
                                key={day.day_label}
                                value={day.day_label}
                              >
                                {day.day_label}
                              </TabsTrigger>
                            ))}
                            <TabsTrigger value="grocery">
                              <ShoppingBasket className="mr-1 h-3.5 w-3.5" />
                              Grocery List
                            </TabsTrigger>
                          </TabsList>

                          {activePlan.plan_data.days.map((day) => (
                            <TabsContent
                              key={day.day_label}
                              value={day.day_label}
                              className="space-y-4"
                            >
                              <div className="flex flex-wrap gap-3 rounded-lg bg-secondary/60 px-4 py-2.5 text-xs tabular-nums">
                                <span className="font-semibold">
                                  Day Totals (Est.): {day.total_calories} kcal
                                </span>
                                <span>Protein: {day.total_protein_g} g</span>
                                <span>Carbs: {day.total_carbs_g} g</span>
                                <span>Fat: {day.total_fat_g} g</span>
                              </div>

                              <div className="grid gap-4 md:grid-cols-2">
                                {day.meals.map((meal, idx) => (
                                  <Card key={`${meal.slot}-${idx}`}>
                                    <CardHeader className="pb-2">
                                      <div className="flex items-center justify-between">
                                        <Badge variant="outline">
                                          {meal.slot.toUpperCase()}
                                        </Badge>
                                        <span className="text-xs font-medium tabular-nums text-muted-foreground">
                                          ~{meal.calories} kcal · P{" "}
                                          {meal.protein_g}g · C {meal.carbs_g}g
                                          · F {meal.fat_g}g
                                        </span>
                                      </div>
                                      <CardTitle className="pt-1 text-base">
                                        {meal.name}
                                      </CardTitle>
                                      <CardDescription>
                                        Serving: {meal.serving_size}
                                      </CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-3 text-xs">
                                      {meal.ingredients.length > 0 && (
                                        <div>
                                          <p className="font-semibold text-foreground">
                                            Ingredients
                                          </p>
                                          <p className="mt-0.5 text-muted-foreground">
                                            {meal.ingredients.join(", ")}
                                          </p>
                                        </div>
                                      )}
                                      {meal.recipe_steps.length > 0 && (
                                        <div>
                                          <p className="flex items-center gap-1 font-semibold text-foreground">
                                            <ChefHat className="h-3.5 w-3.5" />
                                            Quick Prep
                                          </p>
                                          <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-muted-foreground">
                                            {meal.recipe_steps.map((s, i) => (
                                              <li key={i}>{s}</li>
                                            ))}
                                          </ol>
                                        </div>
                                      )}
                                      {meal.substitutions.length > 0 && (
                                        <div className="rounded-lg bg-secondary/50 p-2.5">
                                          <p className="font-semibold text-foreground">
                                            Substitutions
                                          </p>
                                          <ul className="mt-1 space-y-1 text-muted-foreground">
                                            {meal.substitutions.map((sub, i) => (
                                              <li key={i}>
                                                <span className="font-medium text-foreground">
                                                  {sub.alternative_name}
                                                </span>{" "}
                                                ({sub.serving_size}) —{" "}
                                                {sub.reason}
                                              </li>
                                            ))}
                                          </ul>
                                        </div>
                                      )}
                                      <div className="flex flex-wrap gap-2 pt-1">
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          className="h-7 px-2.5 text-xs"
                                          disabled={
                                            swappingKey ===
                                            `${day.day_label}:${meal.slot}`
                                          }
                                          onClick={() =>
                                            handleSwapMeal(
                                              activePlan.id,
                                              day.day_label,
                                              meal
                                            )
                                          }
                                        >
                                          {swappingKey ===
                                          `${day.day_label}:${meal.slot}` ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                          ) : (
                                            <RefreshCw className="h-3 w-3" />
                                          )}
                                          Swap meal
                                        </Button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="secondary"
                                          className="h-7 px-2.5 text-xs"
                                          disabled={
                                            loggingKey ===
                                            `${day.day_label}:${meal.slot}`
                                          }
                                          onClick={() =>
                                            handleLogMealToTracker(
                                              day.day_label,
                                              meal
                                            )
                                          }
                                        >
                                          {loggingKey ===
                                          `${day.day_label}:${meal.slot}` ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                          ) : (
                                            <Plus className="h-3 w-3" />
                                          )}
                                          Log to tracker
                                        </Button>
                                      </div>
                                    </CardContent>
                                  </Card>
                                ))}
                              </div>
                            </TabsContent>
                          ))}

                          <TabsContent value="grocery">
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                              {activePlan.plan_data.grocery_list.map((cat) => (
                                <Card key={cat.category}>
                                  <CardHeader className="pb-2">
                                    <CardTitle className="text-sm">
                                      {cat.category}
                                    </CardTitle>
                                  </CardHeader>
                                  <CardContent>
                                    <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                                      {cat.items.map((item) => (
                                        <li key={item}>{item}</li>
                                      ))}
                                    </ul>
                                  </CardContent>
                                </Card>
                              ))}
                            </div>
                          </TabsContent>
                        </Tabs>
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
