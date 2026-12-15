"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Loader2,
  Send,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { ProtectedShell } from "@/components/layout/protected-shell";
import { ApiError, assistantApi } from "@/lib/api-client";
import type { ChatMessage } from "@/types/api";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ErrorState, PageSkeleton } from "@/components/common/state-views";

const SUGGESTED_PROMPTS = [
  "What are good high-protein Indian vegetarian breakfast ideas?",
  "How should I structure rest days between strength workouts?",
  "How can I stay hydrated and hit 8,000 steps on a busy workday?",
];

export default function AssistantPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [input, setInput] = useState("");
  const [includeContext, setIncludeContext] = useState(true);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const history = await assistantApi.history();
      setMessages(history);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load assistant history."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    assistantApi
      .history()
      .then((history) => {
        if (active) setMessages(history);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load assistant history."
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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 2 || sending) return;
    setSending(true);
    setSendError(null);
    setInput("");

    try {
      const res = await assistantApi.chat({
        message: trimmed,
        include_profile_context: includeContext,
      });
      setMessages((prev) => [
        ...prev,
        res.user_message,
        res.assistant_message,
      ]);
    } catch (err) {
      setInput(trimmed);
      setSendError(
        err instanceof ApiError
          ? err.message
          : "Unable to send message right now."
      );
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    try {
      await assistantApi.clearHistory();
      setMessages([]);
    } catch (err) {
      setSendError(
        err instanceof ApiError ? err.message : "Could not clear history."
      );
    }
  }

  return (
    <ProtectedShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              AI Wellness Assistant
            </h1>
            <p className="text-sm text-muted-foreground">
              Ask general nutrition and fitness questions. Never diagnoses
              diseases or prescribes medical treatments.
            </p>
          </div>
          {messages.length > 0 && (
            <Button variant="outline" size="sm" onClick={handleClear}>
              <Trash2 className="h-4 w-4" />
              Clear chat
            </Button>
          )}
        </div>

        {loading && <PageSkeleton />}
        {!loading && error && (
          <ErrorState message={error} onRetry={loadHistory} />
        )}

        {!loading && !error && (
          <Card className="flex flex-col">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 border-b border-border/70">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-primary" />
                  Groq Wellness Coach
                </CardTitle>
                <CardDescription>
                  General wellness Q&A with optional saved profile context
                </CardDescription>
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  id="useContext"
                  checked={includeContext}
                  onCheckedChange={setIncludeContext}
                />
                <Label htmlFor="useContext">Use my saved goals & profile</Label>
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-4 pt-5">
              <div className="min-h-[360px] max-h-[520px] space-y-3 overflow-y-auto pr-1">
                {messages.length === 0 ? (
                  <div className="flex h-80 flex-col items-center justify-center text-center">
                    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Bot className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-medium">
                      Start a wellness conversation
                    </p>
                    <p className="mt-1 max-w-md text-xs text-muted-foreground">
                      Try one of these questions or ask anything about meal
                      prep, macros, or exercise form.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {SUGGESTED_PROMPTS.map((prompt) => (
                        <Button
                          key={prompt}
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-auto whitespace-normal py-1.5 text-left text-xs"
                          onClick={() => sendMessage(prompt)}
                        >
                          {prompt}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isUser = msg.role === "user";
                    return (
                      <div
                        key={msg.id}
                        className={`flex gap-3 ${
                          isUser ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                            isUser
                              ? "bg-primary text-primary-foreground"
                              : "border border-border/80 bg-secondary/50 text-foreground"
                          }`}
                        >
                          <div className="mb-1 flex items-center gap-2 text-[11px] opacity-80">
                            {isUser ? (
                              <UserIcon className="h-3 w-3" />
                            ) : (
                              <Bot className="h-3 w-3" />
                            )}
                            <span>{isUser ? "You" : "VitalPulse AI"}</span>
                            {msg.safety_flagged && !isUser && (
                              <Badge variant="warning" className="text-[10px]">
                                <AlertTriangle className="h-2.5 w-2.5" />
                                Professional care recommended
                              </Badge>
                            )}
                          </div>
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {sendError && (
                <Alert variant="destructive">
                  <AlertDescription>{sendError}</AlertDescription>
                </Alert>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input);
                }}
                className="flex flex-col gap-2 border-t border-border/70 pt-4 sm:flex-row"
              >
                <Textarea
                  rows={2}
                  placeholder="Ask about balanced Indian meals, workout recovery, protein goals..."
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage(input);
                    }
                  }}
                  className="min-h-[56px] flex-1 resize-none"
                />
                <Button
                  type="submit"
                  disabled={sending || input.trim().length < 2}
                  className="sm:h-auto sm:px-5"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Send
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </ProtectedShell>
  );
}
