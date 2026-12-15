"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, HeartPulse, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { WellnessDisclaimer } from "@/components/common/state-views";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setValidationError("Please enter a valid email address.");
      return;
    }
    setSubmitted(true);
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-background px-4 py-8">
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <HeartPulse className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold">VitalPulse AI</span>
        </Link>
        <ThemeToggle />
      </div>

      <div className="mx-auto w-full max-w-md space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Password recovery</CardTitle>
            <CardDescription>
              Request assistance with regaining access to your account.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert variant="warning">
              <Info className="h-4 w-4" />
              <AlertTitle>Email delivery not yet configured</AlertTitle>
              <AlertDescription>
                Automated password-reset email delivery is not enabled in this
                environment yet. Submitting this form will not send an email.
              </AlertDescription>
            </Alert>

            <form onSubmit={handleSubmit} className="space-y-4">
              {validationError && (
                <Alert variant="destructive">
                  <AlertDescription>{validationError}</AlertDescription>
                </Alert>
              )}

              {submitted && (
                <Alert variant="info">
                  <AlertDescription>
                    Email delivery is currently disabled, so no reset link was
                    dispatched to <span className="font-medium">{email}</span>.
                    Please contact your administrator or create a new account if
                    needed.
                  </AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="resetEmail">Account email address</Label>
                <Input
                  id="resetEmail"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setSubmitted(false);
                  }}
                />
              </div>

              <Button type="submit" className="w-full" variant="outline">
                Check recovery availability
              </Button>
            </form>
          </CardContent>
          <CardFooter className="justify-center border-t border-border/60 pt-4 text-xs">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to sign in
            </Link>
          </CardFooter>
        </Card>

        <WellnessDisclaimer compact />
      </div>

      <div />
    </div>
  );
}
