"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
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
import {
  CURATED_WEBGPU_MODELS,
  isHighMemoryRiskForDevice,
  loadAllPrebuiltWebGpuModels,
  type WebGpuTier,
  type WebLlmCatalogEntry,
} from "@/lib/ai/local-ai";
import {
  OPENSOURCE_PRESETS,
  type AiProviderKind,
  type OpenSourcePresetId,
} from "@/lib/ai/provider";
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

const TIER_META: Record<
  WebGpuTier,
  { title: string; subtitle: string; badge: string }
> = {
  compact: {
    title: "Compact (1.5B–3B)",
    subtitle: "Fastest & safest on phones and 4–8 GB laptops",
    badge: "~1.6–2.3 GB",
  },
  balanced: {
    title: "Balanced (4B)",
    subtitle: "Best quality-to-speed ratio for most laptops",
    badge: "~3.4–3.9 GB",
  },
  powerhouse: {
    title: "Powerhouse (7B–9B)",
    subtitle: "Flagship local reasoning for 16 GB+ Apple Silicon & desktop GPUs",
    badge: "~4.6–6.4 GB",
  },
};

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
    openSourceConnected,
    openSourcePreset,
    openSourceBaseUrl,
    openSourceAccountLabel,
    openSourceModel,
    openSourceModels,
    localConfig,
    webGpuSupported,
    deviceProfile,
    ollamaModels,
    loadingModels,
    googleOAuthAvailable,
    dialogOpen,
    closeConnectDialog,
    selectActiveProvider,
    setGeminiModel,
    setClaudeModel,
    setOpenSourceModel,
    selectOpenSourcePreset,
    updateLocalConfig,
    connectGeminiApiKey,
    connectGeminiGoogleOAuth,
    refreshGeminiModels,
    disconnectGemini,
    connectClaudeApiKey,
    refreshClaudeModels,
    disconnectClaude,
    connectOpenSourceApiKey,
    refreshOpenSourceModels,
    disconnectOpenSource,
    testAndLoadOllamaModels,
    activateLocalAi,
  } = useAiAccount();

  const [tab, setTab] = useState<AiProviderKind>("gemini");
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [claudeKeyInput, setClaudeKeyInput] = useState("");
  const [osKeyInput, setOsKeyInput] = useState("");
  const [osUrlInput, setOsUrlInput] = useState(openSourceBaseUrl);
  const [showKey, setShowKey] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modelSearch, setModelSearch] = useState("");
  const [customModel, setCustomModel] = useState("");
  const [ollamaUrlInput, setOllamaUrlInput] = useState(localConfig.ollamaUrl);

  // Local WebGPU tier filter & full searchable MLC catalog
  const [webGpuTier, setWebGpuTier] = useState<WebGpuTier>("balanced");
  const [showAllMlc, setShowAllMlc] = useState(false);
  const [mlcCatalog, setMlcCatalog] = useState<WebLlmCatalogEntry[]>([]);
  const [mlcSearch, setMlcSearch] = useState("");
  const [loadingMlc, setLoadingMlc] = useState(false);

  useEffect(() => {
    if (dialogOpen) {
      setError(null);
      setModelSearch("");
      setCustomModel("");
      setMlcSearch("");
      setShowAllMlc(false);
      setOllamaUrlInput(localConfig.ollamaUrl);
      setOsUrlInput(openSourceBaseUrl);
      setWebGpuTier(deviceProfile.recommendedTier);
      if (activeProvider) setTab(activeProvider);
    }
  }, [
    dialogOpen,
    activeProvider,
    localConfig.ollamaUrl,
    openSourceBaseUrl,
    deviceProfile.recommendedTier,
  ]);

  const activePresetObj = useMemo(
    () =>
      OPENSOURCE_PRESETS.find((p) => p.id === openSourcePreset) ??
      OPENSOURCE_PRESETS[0],
    [openSourcePreset]
  );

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

  const filteredOpenSourceModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return openSourceModels;
    return openSourceModels.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q)
    );
  }, [openSourceModels, modelSearch]);

  const tieredWebGpuModels = useMemo(
    () => CURATED_WEBGPU_MODELS.filter((m) => m.tier === webGpuTier),
    [webGpuTier]
  );

  const filteredMlcCatalog = useMemo(() => {
    const q = mlcSearch.trim().toLowerCase();
    const list = q
      ? mlcCatalog.filter((m) => m.id.toLowerCase().includes(q))
      : mlcCatalog;
    return list.slice(0, 30);
  }, [mlcCatalog, mlcSearch]);

  const selectedModelHighRisk = isHighMemoryRiskForDevice(
    localConfig.webGpuModel,
    deviceProfile
  );

  const handleOpenAllMlc = async () => {
    setShowAllMlc((prev) => !prev);
    if (mlcCatalog.length > 0) return;
    setLoadingMlc(true);
    try {
      const list = await loadAllPrebuiltWebGpuModels();
      setMlcCatalog(list);
    } finally {
      setLoadingMlc(false);
    }
  };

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

  const handleOpenSourceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const list = await connectOpenSourceApiKey({
        preset: openSourcePreset,
        baseUrl: osUrlInput,
        apiKey: osKeyInput,
      });
      setOsKeyInput("");
      toast({
        title: `${activePresetObj.label} connected`,
        description: `Loaded ${list.length} open-source models (BYOK, no Aralin daily limit).`,
        tone: "success",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not verify Open Source API key."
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
        description="Use Gemini, Claude, powerful Open Source cloud models (70B+), or on-device Local AI."
        className="w-[min(94vw,600px)] max-h-[88dvh] overflow-y-auto p-5 sm:p-6"
      >
        <div className="space-y-5">
          {/* 4-Provider Tab Switcher */}
          <SegmentedControl<AiProviderKind>
            ariaLabel="AI provider"
            layoutId="ai-hub-provider-tab"
            size="sm"
            value={tab}
            onChange={(next) => {
              setTab(next);
              setError(null);
              setModelSearch("");
              setCustomModel("");
            }}
            className="w-full grid grid-cols-2 sm:grid-cols-4 gap-0.5 rounded-2xl sm:rounded-full"
            options={[
              { value: "gemini", label: "Gemini" },
              { value: "claude", label: "Claude" },
              { value: "opensource", label: "Open Source" },
              { value: "local", label: "Local AI" },
            ]}
          />

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft/75 p-3 text-xs text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{error}</span>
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
                    className="w-full rounded-full"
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
                    className="w-full rounded-full"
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
                        className="rounded-full"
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
                    className="rounded-full"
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
                    className="w-full rounded-full"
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
                        className="rounded-full"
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
                    className="rounded-full"
                    disabled={customModel.trim().length < 3}
                  >
                    Use ID
                  </Button>
                </form>
              </div>
            ))}

          {/* ==================== OPEN SOURCE CLOUD TAB (70B–235B) ==================== */}
          {tab === "opensource" && (
            <div className="space-y-4">
              {/* Preset pills: Groq | OpenRouter | DeepSeek | Custom URL */}
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {OPENSOURCE_PRESETS.map((preset) => {
                  const active = openSourcePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        selectOpenSourcePreset(preset.id as OpenSourcePresetId);
                        setOsUrlInput(preset.baseUrl);
                        setError(null);
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? "border-[#141414] bg-[#141414] text-[#f4f1ea]"
                          : "border-border bg-surface text-ink-secondary hover:text-ink"
                      }`}
                    >
                      <Globe className="h-3 w-3 shrink-0" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              {!openSourceConnected ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-border bg-surface-subtle/65 p-4 space-y-2 text-xs leading-relaxed text-ink-secondary">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-ink">
                        {activePresetObj.label} (Open-Weight Models)
                      </p>
                      <Badge variant="success" className="text-[10px]">
                        Works on mobile
                      </Badge>
                    </div>
                    <p>{activePresetObj.description}</p>
                    <a
                      href={activePresetObj.keyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-accent-ink hover:underline"
                    >
                      <span>Get a {activePresetObj.label} API key</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  <form onSubmit={handleOpenSourceSubmit} className="space-y-3">
                    {openSourcePreset === "custom" && (
                      <div className="space-y-1">
                        <label
                          htmlFor="os-base-url"
                          className="block text-[11px] font-semibold text-ink-secondary"
                        >
                          OpenAI-compatible Base URL
                        </label>
                        <input
                          id="os-base-url"
                          type="url"
                          value={osUrlInput}
                          onChange={(e) => setOsUrlInput(e.target.value)}
                          placeholder="https://api.together.xyz/v1"
                          className="w-full rounded-xl border border-border bg-bg/60 px-3.5 py-2.5 font-mono text-base sm:text-xs text-ink focus:border-accent focus:bg-surface focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="relative">
                      <input
                        type={showKey ? "text" : "password"}
                        value={osKeyInput}
                        onChange={(e) => setOsKeyInput(e.target.value)}
                        placeholder={activePresetObj.keyHint}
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
                      disabled={submitting || osKeyInput.trim().length < 10}
                      className="w-full rounded-full"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Verifying and discovering models...</span>
                        </>
                      ) : (
                        <span>Connect {activePresetObj.label}</span>
                      )}
                    </Button>
                  </form>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success-border/70 bg-success-soft/50 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink truncate">
                        {openSourceAccountLabel}
                      </p>
                      <p className="text-[11px] text-ink-secondary truncate">
                        {openSourceModels.length} open-source models · No Aralin daily cap
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {activeProvider !== "opensource" && (
                        <Button
                          size="sm"
                          className="rounded-full"
                          onClick={() => {
                            selectActiveProvider("opensource");
                            toast({
                              title: `Switched to ${activePresetObj.label}`,
                              description: `Active model: ${openSourceModel}`,
                              tone: "success",
                            });
                          }}
                        >
                          Use {activePresetObj.label}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={loadingModels}
                        onClick={() => void refreshOpenSourceModels()}
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${loadingModels ? "animate-spin" : ""}`}
                        />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={disconnectOpenSource}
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
                      placeholder="Filter open models (llama-3.3, qwen3, deepseek, :free)..."
                      className="w-full rounded-xl border border-border bg-bg/60 py-2 pl-9 pr-3 text-base sm:text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                    />
                  </div>

                  <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                    {filteredOpenSourceModels.slice(0, 60).map((m) => {
                      const isSelected = m.id === openSourceModel;
                      const ctx = formatContextWindow(m.inputTokenLimit);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setOpenSourceModel(m.id);
                            selectActiveProvider("opensource");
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
                              <span className="text-xs font-semibold text-ink truncate">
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
                      if (customModel.trim().length < 2) return;
                      setOpenSourceModel(customModel.trim());
                      selectActiveProvider("opensource");
                      setCustomModel("");
                    }}
                    className="flex gap-2 border-t border-border pt-3"
                  >
                    <input
                      type="text"
                      value={customModel}
                      onChange={(e) => setCustomModel(e.target.value)}
                      placeholder="Any custom open-source model ID..."
                      className="flex-1 rounded-xl border border-border bg-bg/60 px-3 py-2 font-mono text-base sm:text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="secondary"
                      className="rounded-full"
                      disabled={customModel.trim().length < 2}
                    >
                      Use ID
                    </Button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* ==================== LOCAL AI TAB (1.5B–9B WebGPU + Ollama + Extractive) ==================== */}
          {tab === "local" && (
            <div className="space-y-4">
              {/* Engine choice: WebGPU | Ollama | Extractive */}
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  {
                    id: "webgpu" as const,
                    label: "Browser WebGPU",
                    sub: webGpuSupported
                      ? "1.5B–9B on device"
                      : "Not supported here",
                    icon: Cpu,
                    disabled: !webGpuSupported,
                  },
                  {
                    id: "ollama" as const,
                    label: "Ollama / Local URL",
                    sub: "7B–70B on PC",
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

              {/* Tiered WebGPU Open-Source Model Picker (Compact | Balanced | Powerhouse) */}
              {localConfig.engine === "webgpu" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-secondary">
                      Choose device tier (cached locally after first download)
                    </span>
                    <Badge variant="success" className="text-[10px]">
                      Recommended: {deviceProfile.recommendedTier}
                    </Badge>
                  </div>

                  {/* 3-Tier Switcher */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["compact", "balanced", "powerhouse"] as const).map(
                      (tier) => {
                        const active = webGpuTier === tier;
                        const isRec = deviceProfile.recommendedTier === tier;
                        return (
                          <button
                            key={tier}
                            type="button"
                            onClick={() => setWebGpuTier(tier)}
                            className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center transition-colors cursor-pointer ${
                              active
                                ? "border-[#141414] bg-[#141414] text-[#f4f1ea]"
                                : "border-border bg-surface text-ink hover:bg-surface-subtle/60"
                            }`}
                          >
                            <span className="text-[11px] font-semibold">
                              {tier === "compact"
                                ? "Compact"
                                : tier === "balanced"
                                  ? "Balanced"
                                  : "Powerhouse"}
                              {isRec ? " ★" : ""}
                            </span>
                            <span
                              className={`font-mono text-[10px] ${
                                active ? "text-[#f4f1ea]/75" : "text-ink-muted"
                              }`}
                            >
                              {TIER_META[tier].badge}
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>

                  <p className="text-[11px] text-ink-muted">
                    {TIER_META[webGpuTier].subtitle}
                  </p>

                  {/* Smart VRAM Guardrail Warning when picking heavy 7B-9B model on mobile/low-RAM */}
                  {selectedModelHighRisk && (
                    <div className="flex items-start gap-2 rounded-xl border border-highlight/40 bg-highlight-soft/75 p-3 text-xs text-ink">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-highlight" />
                      <div className="space-y-1">
                        <p className="font-semibold">
                          High memory model selected on this device
                        </p>
                        <p className="text-[11px] leading-relaxed text-ink-secondary">
                          7B–9B in-browser models need 4.5–6.4 GB VRAM and may
                          crash mobile or 4 GB browser tabs. For fast 70B+
                          models on mobile, try the{" "}
                          <button
                            type="button"
                            onClick={() => setTab("opensource")}
                            className="font-semibold text-accent-ink underline cursor-pointer"
                          >
                            Open Source cloud tab
                          </button>{" "}
                          or pick a Compact 1.5B–3B model.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {tieredWebGpuModels.map((m) => {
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
                            <div className="flex flex-wrap items-center gap-1.5">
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

                  {/* Expandable Search Over Full Installed WebLLM Catalog */}
                  <div className="border-t border-border pt-2.5">
                    <button
                      type="button"
                      onClick={() => void handleOpenAllMlc()}
                      className="text-xs font-semibold text-accent-ink hover:underline cursor-pointer"
                    >
                      {showAllMlc
                        ? "Hide full WebLLM catalog"
                        : "Browse all installed WebLLM open-source models →"}
                    </button>

                    {showAllMlc && (
                      <div className="mt-2.5 space-y-2">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                          <input
                            type="search"
                            value={mlcSearch}
                            onChange={(e) => setMlcSearch(e.target.value)}
                            placeholder="Search all MLC models (qwen3.5, deepseek, llama, mistral, gemma)..."
                            className="w-full rounded-xl border border-border bg-bg/60 py-2 pl-9 pr-3 text-base sm:text-xs text-ink focus:border-accent focus:bg-surface focus:outline-none"
                          />
                        </div>
                        {loadingMlc ? (
                          <div className="flex items-center gap-2 py-3 text-xs text-ink-muted">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Loading WebLLM catalog...</span>
                          </div>
                        ) : (
                          <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                            {filteredMlcCatalog.map((entry) => {
                              const active =
                                localConfig.webGpuModel === entry.id;
                              return (
                                <button
                                  key={entry.id}
                                  type="button"
                                  onClick={() =>
                                    updateLocalConfig({ webGpuModel: entry.id })
                                  }
                                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left text-[11px] cursor-pointer ${
                                    active
                                      ? "border-accent bg-accent-soft/55"
                                      : "border-border bg-surface hover:bg-surface-subtle/60"
                                  }`}
                                >
                                  <span className="truncate font-mono text-ink">
                                    {entry.id}
                                  </span>
                                  {entry.vramMB > 0 && (
                                    <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                                      ~{(entry.vramMB / 1024).toFixed(1)} GB
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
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
                        className="rounded-full"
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
                          className={`rounded-full border px-3 py-1 font-mono text-[11px] cursor-pointer transition-colors ${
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

                  <p className="text-[11px] leading-relaxed text-ink-muted">
                    Recommended local pulls:{" "}
                    <code className="font-mono text-ink">qwen3:8b</code>,{" "}
                    <code className="font-mono text-ink">llama3.1:8b</code>,{" "}
                    <code className="font-mono text-ink">deepseek-r1:8b</code>,
                    or <code className="font-mono text-ink">gemma3:12b</code>.
                    Start Ollama with{" "}
                    <code className="font-mono text-ink">
                      OLLAMA_ORIGINS=&quot;*&quot;
                    </code>{" "}
                    so this browser can connect.
                  </p>
                </div>
              )}

              {/* Instant Extractive Explainer */}
              {localConfig.engine === "extractive" && (
                <div className="rounded-xl border border-border bg-surface-subtle/50 p-4 text-xs leading-relaxed text-ink-secondary">
                  Generates citation-linked summaries, flashcards, and quizzes
                  instantly on any phone or laptop with zero downloads and zero
                  API keys.
                </div>
              )}

              <Button
                type="button"
                size="lg"
                className="w-full rounded-full"
                onClick={() => {
                  activateLocalAi({
                    ...localConfig,
                    ollamaUrl: ollamaUrlInput,
                  });
                  closeConnectDialog();
                  toast({
                    title: "Local AI active",
                    description:
                      localConfig.engine === "webgpu"
                        ? `Using ${localConfig.webGpuModel.replace(/-q4f16_1-MLC$/i, "")} in your browser.`
                        : localConfig.engine === "ollama"
                          ? `Using ${localConfig.ollamaModel || "Ollama"} at ${ollamaUrlInput}.`
                          : "Using Instant Extractive mode (offline, no key).",
                    tone: "success",
                  });
                }}
              >
                <span>Use Local AI</span>
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
