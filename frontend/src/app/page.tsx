import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bot,
  Dumbbell,
  HeartPulse,
  ShieldCheck,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { WellnessDisclaimer } from "@/components/common/state-views";

const FEATURES = [
  {
    icon: Utensils,
    title: "AI Indian Diet Planner",
    description:
      "Daily and weekly vegetarian & non-vegetarian Indian meal plans with macro breakdowns, substitutions, recipes, and grocery lists.",
  },
  {
    icon: Dumbbell,
    title: "AI Workout Planner",
    description:
      "Home and gym routines across beginner to advanced levels with sets, reps, rest intervals, rest days, and injury-aware alternatives.",
  },
  {
    icon: Activity,
    title: "Daily Health Tracker",
    description:
      "Log weight, hydration, sleep, daily steps, calories, and completed workouts with weekly Recharts analytics.",
  },
  {
    icon: Bot,
    title: "Context-Aware AI Coach",
    description:
      "Ask general nutrition and training questions tailored to your saved goals, preferences, allergies, and limitations.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <HeartPulse className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight">
              VitalPulse AI
            </span>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/register">Get started</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
        <section className="mx-auto max-w-3xl text-center">
          <Badge variant="default" className="mb-4">
            <ShieldCheck className="h-3.5 w-3.5" />
            Privacy-first wellness & fitness workspace
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">
            Personalized nutrition, training, and daily health tracking.
          </h1>
          <p className="mt-4 text-base text-muted-foreground sm:text-lg leading-relaxed">
            Built with structured AI meal and workout planning, Indian dietary
            support, injury screening, and clean weekly progress analytics.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" asChild>
              <Link href="/register">
                Create free account
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/login">Sign in to dashboard</Link>
            </Button>
          </div>
        </section>

        <section className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title} className="bg-card/80">
                <CardHeader className="pb-2">
                  <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <CardTitle className="text-sm">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {feature.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </section>

        <div className="mt-12">
          <WellnessDisclaimer />
        </div>
      </main>
    </div>
  );
}
