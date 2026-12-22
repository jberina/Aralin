"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { useGeminiAccount } from "./gemini-account-provider";

function formatContextWindow(tokens?: number): string | null {
  if (!tokens) return null;
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, "")}M ctx`;
  }
  if (tokens >= 1_000) {
    return `${Math.round(tokens / 1_000)}K ctx`;
  }
  return `${tokens} ctx`;
}

export function GeminiConnectDialog() {
  const { toast } = useToast();
  const {
    connected,
    authMode,
    accountLabel,
    selectedModel,
    models,
    loadingModels,
    googleOAuthAvailable,
    dialogOpen,
    closeConnectDialog,
    setSelectedModel,
    connectWithApiKey,
    connectWithGoogleOAuth,
    refreshModels,
    disconnect,
  } = useGeminiAccount();

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modelSearch, setModelSearch] = useState("");
  const [customModel, setCustomModel] = useState("");

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
    );
  }, [models, modelSearch]);

  const handleApiKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const discovered = await connectWithApiKey(apiKeyInput);
      setApiKeyInput("");
      toast({
        title: "Gemini account connected",
        description: `Loaded ${discovered.length} available models from your account.`,
        tone: "success",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not verify this Gemini key."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const discovered = await connectWithGoogleOAuth();
      toast({
        title: "Signed in with Google",
        description: `Loaded ${discovered.length} available Gemini models.`,
        tone: "success",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Google sign-in did not complete."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefresh = async () => {
    setError(null);
    try {
      const list = await refreshModels();
      toast({
        title: "Model catalog updated",
        description: `${list.length} Gemini models available on your account.`,
        tone: "success",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not refresh model list."
      );
    }
  };

  const handleApplyCustomModel = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customModel.trim().replace(/^models\//i, "");
    if (!trimmed) return;
    setSelectedModel(trimmed);
    setCustomModel("");
    toast({
      title: "Model selected",
      description: `Aralin will use ${trimmed} for your next lesson.`,
      tone: "success",
    });
  };

  return (
    <Dialog
      open={dialogOpen}
      onOpenChange={(open) => {
        if (!open) {
          setError(null);
          closeConnectDialog();
        }
      }}
    >
      <DialogContent
        title={connected ? "Gemini account and models" : "Sign in to Gemini"}
        description={
          connected
            ? "Choose any model accessible on your Gemini account or enter a custom model ID."
            : "Connect your Gemini account to generate summaries, flashcards, and quizzes with any Gemini model."
        }
        className="w-[min(94vw,540px)] max-h-[88dvh] overflow-y-auto p-5 sm:p-6"
      >
        {!connected ? (
          <div className="space-y-5">
            {googleOAuthAvailable && (
              <div className="space-y-3">
                <Button
                  type="button"
                  size="lg"
                  disabled={submitting}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  <span>Sign in with Google Gemini</span>
                </Button>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-border" />
                  <span className="mx-3 text-[11px] uppercase tracking-wide text-ink-muted">
                    or connect with AI Studio key
                  </span>
                  <div className="flex-grow border-t border-border" />
                </div>
              </div>
            )}

            <div className="rounded-xl border border-border bg-surface-subtle/65 p-4 space-y-2.5 text-xs leading-relaxed text-ink-secondary">
              <p className="font-semibold text-ink">
                Two quick steps with your Google account:
              </p>
              <ol className="list-decimal space-y-1 pl-4">
                <li>
                  Open Google AI Studio while signed into your Google account
                  and create or copy a free Gemini API key.
                </li>
                <li>
                  Paste it below. Aralin verifies it with Google and loads every
                  model your account supports.
                </li>
              </ol>
              <div className="pt-1">
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-accent-ink hover:underline"
                >
                  <span>Open Google AI Studio API keys</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <form onSubmit={handleApiKeySubmit} className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="gemini-connect-key"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Gemini API key
                </label>
                <div className="relative">
                  <input
                    id="gemini-connect-key"
                    type={showKey ? "text" : "password"}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="AIza..."
                    autoComplete="off"
                    className="w-full rounded-xl border border-border bg-bg/60 py-2.5 pl-3.5 pr-11 font-mono text-base sm:text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    aria-label={showKey ? "Hide key" : "Show key"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft/75 p-3 text-xs text-danger">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={submitting || apiKeyInput.trim().length < 15}
                className="w-full"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Verifying account and loading models...</span>
                  </>
                ) : (
                  <span>Connect Gemini account</span>
                )}
              </Button>

              <p className="text-[11px] leading-relaxed text-ink-muted">
                Stored only in this browser and sent only when generating or
                grading your lessons. Never written to a server database.
              </p>
            </form>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Connected Account Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success-border/70 bg-success-soft/50 px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-success" />
                  <p className="text-xs font-semibold text-ink truncate">
                    {accountLabel || "Gemini account connected"}
                  </p>
                </div>
                <p className="mt-0.5 text-[11px] text-ink-secondary">
                  {authMode === "oauth"
                    ? "Connected via Google OAuth"
                    : "Connected via Google AI Studio key"}{" "}
                  · {models.length} models loaded
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={loadingModels}
                  onClick={() => void handleRefresh()}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingModels ? "animate-spin" : ""}`}
                  />
                  <span>Refresh</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    disconnect();
                    toast({
                      title: "Signed out of Gemini",
                      description: "Credentials removed from this browser.",
                    });
                  }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </Button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft/75 p-3 text-xs text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Searchable Model Picker */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="gemini-model-search"
                  className="text-xs font-semibold text-ink-secondary"
                >
                  Active model ({selectedModel})
                </label>
                <Badge variant="accent" className="font-mono text-[10px]">
                  All models accepted
                </Badge>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  id="gemini-model-search"
                  type="search"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Filter models (e.g. 2.5-pro, flash, 3, gemma)..."
                  className="w-full rounded-xl border border-border bg-bg/60 py-2 pl-9 pr-3 text-base sm:text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>

              <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                {filteredModels.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-ink-muted">
                    No listed models match &ldquo;{modelSearch}&rdquo;. You can
                    still type any model ID below.
                  </p>
                ) : (
                  filteredModels.map((m) => {
                    const active = m.id === selectedModel;
                    const ctx = formatContextWindow(m.inputTokenLimit);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSelectedModel(m.id);
                          toast({
                            title: `Switched to ${m.displayName}`,
                            description: `Using ${m.id} for lesson generation and grading.`,
                            tone: "success",
                          });
                        }}
                        className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? "border-accent bg-accent-soft/55"
                            : "border-border bg-surface hover:bg-surface-subtle/60"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-ink">
                              {m.displayName}
                            </span>
                            {ctx && (
                              <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                                {ctx}
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[11px] text-accent-ink truncate">
                            {m.id}
                          </p>
                        </div>
                        {active && (
                          <Check className="mt-1 h-4 w-4 shrink-0 text-accent" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Custom Model ID Override */}
            <form
              onSubmit={handleApplyCustomModel}
              className="border-t border-border pt-4 space-y-2"
            >
              <label
                htmlFor="custom-model-id"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Or enter any custom Gemini / Gemma model ID
              </label>
              <div className="flex gap-2">
                <input
                  id="custom-model-id"
                  type="text"
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  placeholder="e.g. gemini-3-pro-preview"
                  className="flex-1 rounded-xl border border-border bg-bg/60 px-3 py-2 font-mono text-base sm:text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={customModel.trim().length < 3}
                >
                  Use ID
                </Button>
              </div>
            </form>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
