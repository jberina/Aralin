"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Server,
  Zap,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { SegmentedControl } from "@/components/motion/segmented-control";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { CURATED_WEBGPU_MODELS } from "@/lib/ai/local-ai";
import type { AiProviderKind } from "@/lib/ai/provider";
import { useAiAccount } from "./gemini-account-provider";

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
    activeProvider,
    geminiConnected,
    geminiAuthMode,
    geminiAccountLabel,
    geminiModel,
    geminiModels,
    claudeConnected,
    claudeAccountLabel,
    claudeModel,
    claudeModels,
    localConfig,
    webGpuSupported,
    ollamaModels,
    loadingModels,
    googleOAuthAvailable,
    dialogOpen,
    closeConnectDialog,
    selectActiveProvider,
    setGeminiModel,
    setClaudeModel,
    updateLocalConfig,
    connectGeminiApiKey,
    connectGeminiGoogleOAuth,
    refreshGeminiModels,
    disconnectGemini,
    connectClaudeApiKey,
    refreshClaudeModels,
    disconnectClaude,
    testAndLoadOllamaModels,
    activateLocalAi,
  } = useAiAccount();

  const [tab, setTab] = useState<AiProviderKind>("gemini");
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [claudeKeyInput, setClaudeKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modelSearch, setModelSearch] = useState("");
  const [customModel, setCustomModel] = useState("");
  const [ollamaUrlInput, setOllamaUrlInput] = useState(localConfig.ollamaUrl);

  useEffect(() => {
    if (dialogOpen) {
      setError(null);
      setModelSearch("");
      setCustomModel("");
      setOllamaUrlInput(localConfig.ollamaUrl);
      if (activeProvider) setTab(activeProvider);
    }
  }, [dialogOpen, activeProvider, localConfig.ollamaUrl]);

  const filteredGeminiModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return geminiModels;
    return geminiModels.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q)
    );
  }, [geminiModels, modelSearch]);

  const filteredClaudeModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return claudeModels;
    return claudeModels.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q)
    );
  }, [claudeModels, modelSearch]);

  const handleGeminiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const list = await connectGeminiApiKey(geminiKeyInput);
      setGeminiKeyInput("");
      toast({
        title: "Gemini connected",
        description: `Loaded ${list.length} available models from your account.`,
        tone: "success",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not verify Gemini key."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaudeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const list = await connectClaudeApiKey(claudeKeyInput);
      setClaudeKeyInput("");
      toast({
        title: "Claude connected",
        description: `Loaded ${list.length} available Claude models from your account.`,
        tone: "success",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not verify Claude key."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleOAuth = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const list = await connectGeminiGoogleOAuth();
      toast({
        title: "Signed in with Google Gemini",
        description: `Loaded ${list.length} available Gemini models.`,
        tone: "success",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadOllama = async () => {
    setError(null);
    try {
      const found = await testAndLoadOllamaModels(ollamaUrlInput);
      toast({
        title: "Local server connected",
        description: `Found ${found.length} installed model${found.length === 1 ? "" : "s"}.`,
        tone: "success",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not connect to Ollama."
      );
    }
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
        title="AI account and models"
        description="Connect your Gemini account, Claude account, or run Local AI with no API key."
        className="w-[min(94vw,560px)] max-h-[88dvh] overflow-y-auto p-5 sm:p-6"
      >
        <div className="space-y-5">
          {/* 3-Provider Tab Switcher */}
          <SegmentedControl<AiProviderKind>
            ariaLabel="AI provider"
            layoutId="ai-hub-provider-tab"
            size="md"
            value={tab}
            onChange={(next) => {
              setTab(next);
              setError(null);
              setModelSearch("");
              setCustomModel("");
            }}
            className="w-full grid grid-cols-3"
            options={[
              { value: "gemini", label: "Gemini" },
              { value: "claude", label: "Claude" },
              { value: "local", label: "Local AI" },
            ]}
          />

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft/75 p-3 text-xs text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ==================== GEMINI TAB ==================== */}
          {tab === "gemini" &&
            (!geminiConnected ? (
              <div className="space-y-4">
                {googleOAuthAvailable && (
                  <Button
                    type="button"
                    size="lg"
                    disabled={submitting}
                    onClick={() => void handleGoogleOAuth()}
                    className="w-full"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <KeyRound className="h-4 w-4" />
                    )}
                    <span>Sign in with Google Gemini</span>
                  </Button>
                )}

                <div className="rounded-xl border border-border bg-surface-subtle/65 p-4 space-y-2 text-xs leading-relaxed text-ink-secondary">
                  <p className="font-semibold text-ink">
                    Connect with Google AI Studio
                  </p>
                  <p>
                    Create or copy a free Gemini API key while signed into your
                    Google account, then paste it below to unlock every Gemini
                    and Gemma model your account supports.
                  </p>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-accent-ink hover:underline"
                  >
                    <span>Open Google AI Studio keys</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <form onSubmit={handleGeminiSubmit} className="space-y-3">
                  <div className="relative">
                    <input
                      type={showKey ? "text" : "password"}
                      value={geminiKeyInput}
                      onChange={(e) => setGeminiKeyInput(e.target.value)}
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

                  <Button
                    type="submit"
                    size="lg"
                    disabled={submitting || geminiKeyInput.trim().length < 15}
                    className="w-full"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Verifying and loading models...</span>
                      </>
                    ) : (
                      <span>Connect Gemini account</span>
                    )}
                  </Button>
                </form>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success-border/70 bg-success-soft/50 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink truncate">
                      {geminiAccountLabel}
                    </p>
                    <p className="text-[11px] text-ink-secondary">
                      {geminiAuthMode === "oauth"
                        ? "Google OAuth"
                        : "AI Studio key"}{" "}
                      · {geminiModels.length} models
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {activeProvider !== "gemini" && (
                      <Button
                        size="sm"
                        onClick={() => {
                          selectActiveProvider("gemini");
                          toast({
                            title: "Switched to Gemini",
                            description: `Active model: ${geminiModel}`,
                            tone: "success",
                          });
                        }}
                      >
                        Use Gemini
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={loadingModels}
                      onClick={() => void refreshGeminiModels()}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loadingModels ? "animate-spin" : ""}`}
                      />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={disconnectGemini}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="search"
                    value={modelSearch}
                    onChange={(e) => setModelSearch(e.target.value)}
                    placeholder="Filter Gemini models (2.5-pro, flash, 3, gemma)..."
                    className="w-full rounded-xl border border-border bg-bg/60 py-2 pl-9 pr-3 text-base sm:text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                  />
                </div>

                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {filteredGeminiModels.map((m) => {
                    const isSelected = m.id === geminiModel;
                    const ctx = formatContextWindow(m.inputTokenLimit);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setGeminiModel(m.id);
                          selectActiveProvider("gemini");
                          toast({
                            title: m.displayName,
                            description: `Active model set to ${m.id}.`,
                            tone: "success",
                          });
                        }}
                        className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                          isSelected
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
                        {isSelected && (
                          <Check className="mt-1 h-4 w-4 shrink-0 text-accent" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customModel.trim().length < 3) return;
                    setGeminiModel(customModel.trim());
                    selectActiveProvider("gemini");
                    setCustomModel("");
                  }}
                  className="flex gap-2 border-t border-border pt-3"
                >
                  <input
                    type="text"
                    value={customModel}
                    onChange={(e) => setCustomModel(e.target.value)}
                    placeholder="Custom Gemini / Gemma model ID..."
                    className="flex-1 rounded-xl border border-border bg-bg/60 px-3 py-2 font-mono text-base sm:text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={customModel.trim().length < 3}
                  >
                    Use ID
                  </Button>
                </form>
              </div>
            ))}

          {/* ==================== CLAUDE TAB ==================== */}
          {tab === "claude" &&
            (!claudeConnected ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-border bg-surface-subtle/65 p-4 space-y-2 text-xs leading-relaxed text-ink-secondary">
                  <p className="font-semibold text-ink">
                    Connect your Anthropic Claude account
                  </p>
                  <p>
                    Create or copy an API key in Anthropic Console and paste it
                    below. Aralin verifies it with Anthropic and loads every
                    Claude model available on your account (Opus, Sonnet, Haiku).
                  </p>
                  <a
                    href="https://console.anthropic.com/settings/keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-accent-ink hover:underline"
                  >
                    <span>Open Anthropic Console keys</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <form onSubmit={handleClaudeSubmit} className="space-y-3">
                  <div className="relative">
                    <input
                      type={showKey ? "text" : "password"}
                      value={claudeKeyInput}
                      onChange={(e) => setClaudeKeyInput(e.target.value)}
                      placeholder="sk-ant-..."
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

                  <Button
                    type="submit"
                    size="lg"
                    disabled={submitting || claudeKeyInput.trim().length < 20}
                    className="w-full"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Verifying Claude account...</span>
                      </>
                    ) : (
                      <span>Connect Claude account</span>
                    )}
                  </Button>
                </form>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success-border/70 bg-success-soft/50 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink truncate">
                      {claudeAccountLabel}
                    </p>
                    <p className="text-[11px] text-ink-secondary">
                      Anthropic API · {claudeModels.length} Claude models
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {activeProvider !== "claude" && (
                      <Button
                        size="sm"
                        onClick={() => {
                          selectActiveProvider("claude");
                          toast({
                            title: "Switched to Claude",
                            description: `Active model: ${claudeModel}`,
                            tone: "success",
                          });
                        }}
                      >
                        Use Claude
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={loadingModels}
                      onClick={() => void refreshClaudeModels()}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loadingModels ? "animate-spin" : ""}`}
                      />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={disconnectClaude}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="search"
                    value={modelSearch}
                    onChange={(e) => setModelSearch(e.target.value)}
                    placeholder="Filter Claude models (sonnet, opus, haiku)..."
                    className="w-full rounded-xl border border-border bg-bg/60 py-2 pl-9 pr-3 text-base sm:text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                  />
                </div>

                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {filteredClaudeModels.map((m) => {
                    const isSelected = m.id === claudeModel;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setClaudeModel(m.id);
                          selectActiveProvider("claude");
                          toast({
                            title: m.displayName,
                            description: `Active Claude model set to ${m.id}.`,
                            tone: "success",
                          });
                        }}
                        className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "border-accent bg-accent-soft/55"
                            : "border-border bg-surface hover:bg-surface-subtle/60"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-ink">
                            {m.displayName}
                          </p>
                          <p className="font-mono text-[11px] text-accent-ink truncate">
                            {m.id}
                          </p>
                        </div>
                        {isSelected && (
                          <Check className="mt-1 h-4 w-4 shrink-0 text-accent" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customModel.trim().length < 3) return;
                    setClaudeModel(customModel.trim());
                    selectActiveProvider("claude");
                    setCustomModel("");
                  }}
                  className="flex gap-2 border-t border-border pt-3"
                >
                  <input
                    type="text"
                    value={customModel}
                    onChange={(e) => setCustomModel(e.target.value)}
                    placeholder="Custom Claude model ID..."
                    className="flex-1 rounded-xl border border-border bg-bg/60 px-3 py-2 font-mono text-base sm:text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={customModel.trim().length < 3}
                  >
                    Use ID
                  </Button>
                </form>
              </div>
            ))}

          {/* ==================== LOCAL AI TAB ==================== */}
          {tab === "local" && (
            <div className="space-y-4">
              {/* Engine choice: WebGPU | Ollama | Extractive */}
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  {
                    id: "webgpu" as const,
                    label: "Browser WebGPU",
                    sub: webGpuSupported ? "Ready on this device" : "Not supported here",
                    icon: Cpu,
                    disabled: !webGpuSupported,
                  },
                  {
                    id: "ollama" as const,
                    label: "Ollama / Local URL",
                    sub: "localhost:11434",
                    icon: Server,
                    disabled: false,
                  },
                  {
                    id: "extractive" as const,
                    label: "Instant Extractive",
                    sub: "Zero download",
                    icon: Zap,
                    disabled: false,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = localConfig.engine === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => updateLocalConfig({ engine: opt.id })}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        active
                          ? "border-accent bg-accent-soft/55"
                          : "border-border bg-surface hover:bg-surface-subtle/60"
                      }`}
                    >
                      <Icon className="h-4 w-4 text-accent" />
                      <span className="mt-2 text-xs font-semibold text-ink">
                        {opt.label}
                      </span>
                      <span className="text-[11px] text-ink-muted">
                        {opt.sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* WebGPU Model Picker */}
              {localConfig.engine === "webgpu" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink-secondary">
                      Choose an in-browser model (cached locally after first run)
                    </span>
                    <Badge variant="success" className="text-[10px]">
                      WebGPU
                    </Badge>
                  </div>
                  <div className="space-y-1.5">
                    {CURATED_WEBGPU_MODELS.map((m) => {
                      const active = localConfig.webGpuModel === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            updateLocalConfig({ webGpuModel: m.id })
                          }
                          className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                            active
                              ? "border-accent bg-accent-soft/55"
                              : "border-border bg-surface hover:bg-surface-subtle/60"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-ink">
                                {m.label}
                              </span>
                              <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                                {m.sizeLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-ink-secondary">
                              {m.description}
                            </p>
                          </div>
                          {active && (
                            <Check className="mt-1 h-4 w-4 shrink-0 text-accent" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Ollama / LM Studio Connector */}
              {localConfig.engine === "ollama" && (
                <div className="space-y-3 rounded-xl border border-border bg-surface-subtle/50 p-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="ollama-url"
                      className="block text-xs font-semibold text-ink-secondary"
                    >
                      Local server URL (Ollama or LM Studio)
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="ollama-url"
                        type="url"
                        value={ollamaUrlInput}
                        onChange={(e) => setOllamaUrlInput(e.target.value)}
                        placeholder="http://localhost:11434"
                        className="flex-1 rounded-xl border border-border bg-surface px-3 py-2 font-mono text-base sm:text-xs text-ink focus:border-accent focus:outline-none"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={loadingModels}
                        onClick={() => void handleLoadOllama()}
                      >
                        {loadingModels ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <span>Load models</span>
                        )}
                      </Button>
                    </div>
                  </div>

                  {ollamaModels.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {ollamaModels.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() =>
                            updateLocalConfig({
                              ollamaUrl: ollamaUrlInput,
                              ollamaModel: name,
                            })
                          }
                          className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] cursor-pointer transition-colors ${
                            localConfig.ollamaModel === name
                              ? "border-accent bg-accent text-white"
                              : "border-border bg-surface text-ink hover:border-accent-border"
                          }`}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1">
                    <label
                      htmlFor="ollama-model-name"
                      className="block text-xs font-semibold text-ink-secondary"
                    >
                      Model name
                    </label>
                    <input
                      id="ollama-model-name"
                      type="text"
                      value={localConfig.ollamaModel}
                      onChange={(e) =>
                        updateLocalConfig({
                          ollamaUrl: ollamaUrlInput,
                          ollamaModel: e.target.value,
                        })
                      }
                      placeholder="e.g. qwen2.5:7b, llama3.2, mistral"
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 font-mono text-base sm:text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Instant Extractive Note */}
              {localConfig.engine === "extractive" && (
                <div className="rounded-xl border border-border bg-surface-subtle/60 p-4 text-xs leading-relaxed text-ink-secondary">
                  Instant Extractive builds cited summaries, key term
                  definitions, flashcards, and quizzes right on your phone or
                  laptop with zero downloads and zero API keys.
                </div>
              )}

              <Button
                type="button"
                size="lg"
                className="w-full"
                onClick={() => {
                  activateLocalAi({ ollamaUrl: ollamaUrlInput });
                  closeConnectDialog();
                  toast({
                    title: "Local AI active",
                    description:
                      localConfig.engine === "webgpu"
                        ? "In-browser WebGPU model ready for your next lesson."
                        : localConfig.engine === "ollama"
                          ? `Using local server at ${ollamaUrlInput}.`
                          : "Using Instant Extractive mode with zero downloads.",
                    tone: "success",
                  });
                }}
              >
                Use Local AI (no API key)
              </Button>
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-ink-muted">
            API keys stay in your browser and are never stored on a server
            database.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
