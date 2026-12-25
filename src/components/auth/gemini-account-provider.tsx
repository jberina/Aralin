"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  DEFAULT_CLAUDE_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENSOURCE_BASE_URL,
  DEFAULT_OPENSOURCE_MODEL,
  OPENSOURCE_PRESETS,
  SUGGESTED_CLAUDE_MODELS,
  SUGGESTED_GEMINI_MODELS,
  SUGGESTED_OPENSOURCE_MODELS,
  sanitizeModelId,
  type AiProviderKind,
  type DiscoveredModel,
  type OpenSourcePresetId,
} from "@/lib/ai/provider";
import {
  DEFAULT_OLLAMA_URL,
  discoverOllamaModels,
  type LocalAiConfig,
} from "@/lib/ai/local-ai";
import {
  clearClaudeSession,
  clearGeminiSession,
  clearOpenSourceSession,
  getCachedClaudeModels,
  getCachedGeminiModels,
  getCachedOpenSourceModels,
  getSavedActiveProvider,
  getSavedClaudeModel,
  getSavedClientClaudeKey,
  getSavedClientGeminiKey,
  getSavedClientOpenSourceKey,
  getSavedGeminiModel,
  getSavedLocalAiConfig,
  getSavedOAuthSession,
  getSavedOpenSourceBaseUrl,
  getSavedOpenSourceModel,
  getSavedOpenSourcePreset,
  setCachedClaudeModels,
  setCachedGeminiModels,
  setCachedOpenSourceModels,
  setSavedActiveProvider,
  setSavedClaudeModel,
  setSavedClientClaudeKey,
  setSavedClientGeminiKey,
  setSavedClientOpenSourceKey,
  setSavedGeminiModel,
  setSavedLocalAiConfig,
  setSavedOAuthSession,
  setSavedOpenSourceBaseUrl,
  setSavedOpenSourceModel,
  setSavedOpenSourcePreset,
} from "@/lib/ai/client-key";
import { GeminiConnectDialog } from "./gemini-connect-dialog";

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleAccountsWindow extends Window {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (resp: GoogleTokenResponse) => void;
        }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
      };
    };
  };
}

export interface AiAccountContextValue {
  ready: boolean;
  activeProvider: AiProviderKind | null;
  connected: boolean;

  // Built-in Free Cloud AI state (server-hosted Gemini -> Groq fallback)
  freeAiAvailable: boolean;
  freePrimaryModel: string | null;
  freeFallbackAvailable: boolean;

  // Gemini BYOK state
  geminiConnected: boolean;
  geminiAuthMode: "oauth" | "api_key" | "none";
  geminiAccountLabel: string | null;
  geminiModel: string;
  geminiModels: DiscoveredModel[];

  // Claude BYOK state
  claudeConnected: boolean;
  claudeAccountLabel: string | null;
  claudeModel: string;
  claudeModels: DiscoveredModel[];

  // Open Source BYOK cloud state (Groq / OpenRouter / DeepSeek / Custom)
  openSourceConnected: boolean;
  openSourcePreset: OpenSourcePresetId;
  openSourceBaseUrl: string;
  openSourceAccountLabel: string | null;
  openSourceModel: string;
  openSourceModels: DiscoveredModel[];

  // Offline / PC Local AI state (Ollama + Instant Extractive)
  localConfig: LocalAiConfig;
  ollamaModels: string[];

  // Active summary helpers
  activeModelLabel: string;
  activeProviderLabel: string;
  loadingModels: boolean;
  googleOAuthAvailable: boolean;

  // Dialog controls
  dialogOpen: boolean;
  openConnectDialog: () => void;
  closeConnectDialog: () => void;

  // Actions
  selectActiveProvider: (provider: AiProviderKind) => void;
  activateFreeAi: () => void;
  setGeminiModel: (modelId: string) => void;
  setClaudeModel: (modelId: string) => void;
  setOpenSourceModel: (modelId: string) => void;
  selectOpenSourcePreset: (presetId: OpenSourcePresetId) => void;
  updateLocalConfig: (patch: Partial<LocalAiConfig>) => void;
  connectGeminiApiKey: (apiKey: string) => Promise<DiscoveredModel[]>;
  connectGeminiGoogleOAuth: () => Promise<DiscoveredModel[]>;
  refreshGeminiModels: () => Promise<DiscoveredModel[]>;
  disconnectGemini: () => void;
  connectClaudeApiKey: (apiKey: string) => Promise<DiscoveredModel[]>;
  refreshClaudeModels: () => Promise<DiscoveredModel[]>;
  disconnectClaude: () => void;
  connectOpenSourceApiKey: (params: {
    preset: OpenSourcePresetId;
    baseUrl: string;
    apiKey: string;
  }) => Promise<DiscoveredModel[]>;
  refreshOpenSourceModels: () => Promise<DiscoveredModel[]>;
  disconnectOpenSource: () => void;
  testAndLoadOllamaModels: (url: string) => Promise<string[]>;
  activateLocalAi: (overrideConfig?: Partial<LocalAiConfig>) => void;
}

const AiAccountContext = createContext<AiAccountContextValue | null>(null);

function loadGoogleGsiScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Browser environment required."));
      return;
    }
    const win = window as GoogleAccountsWindow;
    if (win.google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const existing = document.getElementById("google-gsi-client");
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("Could not load Google Sign-In script.")),
        { once: true }
      );
      return;
    }
    const script = document.createElement("script");
    script.id = "google-gsi-client";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error("Could not load Google Sign-In script."));
    document.head.appendChild(script);
  });
}

function maskKeyLabel(prefix: string, key: string): string {
  const clean = key.trim();
  if (clean.length <= 8) return prefix;
  return `${prefix} ••••${clean.slice(-4)}`;
}

export function GeminiAccountProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";
  const googleOAuthAvailable = googleClientId.length > 10;

  const [ready, setReady] = useState(false);
  const [activeProvider, setActiveProviderState] =
    useState<AiProviderKind | null>(null);

  const [freeAiAvailable, setFreeAiAvailable] = useState(false);
  const [freePrimaryModel, setFreePrimaryModel] = useState<string | null>(null);
  const [freeFallbackAvailable, setFreeFallbackAvailable] = useState(false);

  const [geminiAuthMode, setGeminiAuthMode] = useState<
    "oauth" | "api_key" | "none"
  >("none");
  const [geminiAccountLabel, setGeminiAccountLabel] = useState<string | null>(
    null
  );
  const [geminiModel, setGeminiModelState] = useState(DEFAULT_GEMINI_MODEL);
  const [geminiModels, setGeminiModels] = useState<DiscoveredModel[]>(
    SUGGESTED_GEMINI_MODELS
  );

  const [claudeConnected, setClaudeConnected] = useState(false);
  const [claudeAccountLabel, setClaudeAccountLabel] = useState<string | null>(
    null
  );
  const [claudeModel, setClaudeModelState] = useState(DEFAULT_CLAUDE_MODEL);
  const [claudeModels, setClaudeModels] = useState<DiscoveredModel[]>(
    SUGGESTED_CLAUDE_MODELS
  );

  const [openSourceConnected, setOpenSourceConnected] = useState(false);
  const [openSourcePreset, setOpenSourcePresetState] =
    useState<OpenSourcePresetId>("groq");
  const [openSourceBaseUrl, setOpenSourceBaseUrlState] = useState(
    DEFAULT_OPENSOURCE_BASE_URL
  );
  const [openSourceAccountLabel, setOpenSourceAccountLabel] = useState<
    string | null
  >(null);
  const [openSourceModel, setOpenSourceModelState] = useState(
    DEFAULT_OPENSOURCE_MODEL
  );
  const [openSourceModels, setOpenSourceModels] = useState<DiscoveredModel[]>(
    SUGGESTED_OPENSOURCE_MODELS
  );

  const [localConfig, setLocalConfigState] = useState<LocalAiConfig>({
    engine: "extractive",
    ollamaUrl: DEFAULT_OLLAMA_URL,
    ollamaModel: "",
  });
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);

  const [loadingModels, setLoadingModels] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    let active = true;

    const oauth = getSavedOAuthSession();
    const gKey = getSavedClientGeminiKey();
    const gModel = getSavedGeminiModel();
    const gCached = getCachedGeminiModels();
    setGeminiModelState(gModel);
    if (gCached.length > 0) setGeminiModels(gCached);

    let gReady = false;
    if (oauth?.accessToken) {
      setGeminiAuthMode("oauth");
      setGeminiAccountLabel(oauth.email || oauth.name || "Google Gemini");
      gReady = true;
    } else if (gKey) {
      setGeminiAuthMode("api_key");
      setGeminiAccountLabel(maskKeyLabel("Gemini", gKey));
      gReady = true;
    }

    const cKey = getSavedClientClaudeKey();
    const cModel = getSavedClaudeModel();
    const cCached = getCachedClaudeModels();
    setClaudeModelState(cModel);
    if (cCached.length > 0) setClaudeModels(cCached);

    let cReady = false;
    if (cKey) {
      setClaudeConnected(true);
      setClaudeAccountLabel(maskKeyLabel("Claude", cKey));
      cReady = true;
    }

    const osPreset = getSavedOpenSourcePreset();
    const osUrl = getSavedOpenSourceBaseUrl();
    const osKey = getSavedClientOpenSourceKey();
    const osModel = getSavedOpenSourceModel();
    const osCached = getCachedOpenSourceModels();
    setOpenSourcePresetState(osPreset);
    setOpenSourceBaseUrlState(osUrl);
    setOpenSourceModelState(osModel);
    if (osCached.length > 0) {
      setOpenSourceModels(osCached);
    } else {
      const presetObj = OPENSOURCE_PRESETS.find((p) => p.id === osPreset);
      if (presetObj) setOpenSourceModels(presetObj.suggestedModels);
    }

    let osReady = false;
    if (osKey) {
      const presetLabel =
        OPENSOURCE_PRESETS.find((p) => p.id === osPreset)?.label ??
        "Open Source";
      setOpenSourceConnected(true);
      setOpenSourceAccountLabel(maskKeyLabel(presetLabel, osKey));
      osReady = true;
    }

    const savedLocal = getSavedLocalAiConfig();
    setLocalConfigState(savedLocal);

    const savedActive = getSavedActiveProvider();
    let initialProvider: AiProviderKind | null = null;
    if (savedActive === "gemini" && gReady) initialProvider = "gemini";
    else if (savedActive === "claude" && cReady) initialProvider = "claude";
    else if (savedActive === "opensource" && osReady)
      initialProvider = "opensource";
    else if (savedActive === "local") initialProvider = "local";
    else if (savedActive === "free") initialProvider = "free";
    else if (gReady) initialProvider = "gemini";
    else if (cReady) initialProvider = "claude";
    else if (osReady) initialProvider = "opensource";

    if (initialProvider) {
      setActiveProviderState(initialProvider);
    }

    // Check if Built-in Free Cloud AI (Gemini 2.5 Flash -> Groq Llama 3.3 70B) is live on server
    void fetch("/api/quota", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            freeAiAvailable?: boolean;
            freePrimaryModel?: string | null;
            freeFallbackAvailable?: boolean;
          } | null
        ) => {
          if (!active) return;
          const isFreeLive = Boolean(data?.freeAiAvailable);
          setFreeAiAvailable(isFreeLive);
          setFreePrimaryModel(data?.freePrimaryModel ?? null);
          setFreeFallbackAvailable(Boolean(data?.freeFallbackAvailable));

          if (isFreeLive && !initialProvider) {
            setActiveProviderState("free");
            setSavedActiveProvider("free");
          } else if (!isFreeLive && initialProvider === "free") {
            setActiveProviderState(null);
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectActiveProvider = useCallback((provider: AiProviderKind) => {
    setActiveProviderState(provider);
    setSavedActiveProvider(provider);
    window.dispatchEvent(new Event("aralin:quota-updated"));
  }, []);

  const activateFreeAi = useCallback(() => {
    selectActiveProvider("free");
  }, [selectActiveProvider]);

  const fetchAndStoreGeminiModels = useCallback(
    async (payload: {
      apiKey?: string;
      oauthToken?: string;
    }): Promise<DiscoveredModel[]> => {
      setLoadingModels(true);
      try {
        const res = await fetch("/api/gemini/models", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          models?: DiscoveredModel[];
          error?: string;
        };
        if (!res.ok || !data.models) {
          throw new Error(
            data.error || "Could not verify your Gemini account."
          );
        }
        const list =
          data.models.length > 0 ? data.models : SUGGESTED_GEMINI_MODELS;
        setGeminiModels(list);
        setCachedGeminiModels(list);
        const current = getSavedGeminiModel();
        if (
          list.length > 0 &&
          !list.some((m) => m.id === current) &&
          current === DEFAULT_GEMINI_MODEL
        ) {
          setGeminiModelState(setSavedGeminiModel(list[0].id));
        }
        return list;
      } finally {
        setLoadingModels(false);
      }
    },
    []
  );

  const connectGeminiApiKey = useCallback(
    async (rawKey: string) => {
      const apiKey = rawKey.trim();
      if (apiKey.length < 15) {
        throw new Error(
          "Enter a valid Gemini API key from Google AI Studio (starts with AIza...)."
        );
      }
      const list = await fetchAndStoreGeminiModels({ apiKey });
      setSavedOAuthSession(null);
      setSavedClientGeminiKey(apiKey);
      setGeminiAuthMode("api_key");
      setGeminiAccountLabel(maskKeyLabel("Gemini", apiKey));
      selectActiveProvider("gemini");
      return list;
    },
    [fetchAndStoreGeminiModels, selectActiveProvider]
  );

  const connectGeminiGoogleOAuth = useCallback(async () => {
    if (!googleOAuthAvailable) {
      throw new Error(
        "Google OAuth client ID is not configured on this deployment. Connect with your Google AI Studio key instead."
      );
    }
    await loadGoogleGsiScript();
    const win = window as GoogleAccountsWindow;
    const oauth2 = win.google?.accounts?.oauth2;
    if (!oauth2) {
      throw new Error("Google Sign-In is unavailable in this browser.");
    }

    const tokenResp = await new Promise<GoogleTokenResponse>(
      (resolve, reject) => {
        const client = oauth2.initTokenClient({
          client_id: googleClientId,
          scope:
            "https://www.googleapis.com/auth/generative-language.retriever https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile",
          callback: (resp) => {
            if (resp.error || !resp.access_token) {
              reject(
                new Error(
                  resp.error_description ||
                    resp.error ||
                    "Google sign-in was cancelled."
                )
              );
            } else {
              resolve(resp);
            }
          },
        });
        client.requestAccessToken({ prompt: "consent" });
      }
    );

    const accessToken = tokenResp.access_token!;
    const expiresInSec = tokenResp.expires_in ?? 3500;
    let email: string | undefined;
    let name: string | undefined;
    try {
      const profileRes = await fetch(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (profileRes.ok) {
        const profile = (await profileRes.json()) as {
          email?: string;
          name?: string;
        };
        email = profile.email;
        name = profile.name;
      }
    } catch {
      // Optional display metadata
    }

    const list = await fetchAndStoreGeminiModels({ oauthToken: accessToken });
    setSavedClientGeminiKey("");
    setSavedOAuthSession({
      accessToken,
      expiresAt: Date.now() + Math.max(300, expiresInSec - 60) * 1000,
      email,
      name,
    });
    setGeminiAuthMode("oauth");
    setGeminiAccountLabel(email || name || "Google Gemini");
    selectActiveProvider("gemini");
    return list;
  }, [
    fetchAndStoreGeminiModels,
    googleClientId,
    googleOAuthAvailable,
    selectActiveProvider,
  ]);

  const refreshGeminiModels = useCallback(async () => {
    const oauth = getSavedOAuthSession();
    const apiKey = getSavedClientGeminiKey();
    if (oauth?.accessToken) {
      return fetchAndStoreGeminiModels({ oauthToken: oauth.accessToken });
    }
    if (apiKey) {
      return fetchAndStoreGeminiModels({ apiKey });
    }
    throw new Error("Connect your Gemini account first.");
  }, [fetchAndStoreGeminiModels]);

  const disconnectGemini = useCallback(() => {
    clearGeminiSession();
    setGeminiAuthMode("none");
    setGeminiAccountLabel(null);
    setGeminiModels(SUGGESTED_GEMINI_MODELS);
    if (activeProvider === "gemini") {
      const fallback = freeAiAvailable
        ? "free"
        : claudeConnected
          ? "claude"
          : openSourceConnected
            ? "opensource"
            : null;
      setActiveProviderState(fallback);
      setSavedActiveProvider(fallback);
    }
    window.dispatchEvent(new Event("aralin:quota-updated"));
  }, [activeProvider, claudeConnected, freeAiAvailable, openSourceConnected]);

  /* ---------- Claude actions ---------- */

  const fetchAndStoreClaudeModels = useCallback(async (apiKey: string) => {
    setLoadingModels(true);
    try {
      const res = await fetch("/api/claude/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey }),
      });
      const data = (await res.json()) as {
        models?: DiscoveredModel[];
        error?: string;
      };
      if (!res.ok || !data.models) {
        throw new Error(data.error || "Could not verify your Claude account.");
      }
      const list =
        data.models.length > 0 ? data.models : SUGGESTED_CLAUDE_MODELS;
      setClaudeModels(list);
      setCachedClaudeModels(list);
      const current = getSavedClaudeModel();
      if (
        list.length > 0 &&
        !list.some((m) => m.id === current) &&
        current === DEFAULT_CLAUDE_MODEL
      ) {
        setClaudeModelState(setSavedClaudeModel(list[0].id));
      }
      return list;
    } finally {
      setLoadingModels(false);
    }
  }, []);

  const connectClaudeApiKey = useCallback(
    async (rawKey: string) => {
      const apiKey = rawKey.trim();
      if (apiKey.length < 20) {
        throw new Error(
          "Enter a valid Anthropic Claude API key (starts with sk-ant-...)."
        );
      }
      const list = await fetchAndStoreClaudeModels(apiKey);
      setSavedClientClaudeKey(apiKey);
      setClaudeConnected(true);
      setClaudeAccountLabel(maskKeyLabel("Claude", apiKey));
      selectActiveProvider("claude");
      return list;
    },
    [fetchAndStoreClaudeModels, selectActiveProvider]
  );

  const refreshClaudeModels = useCallback(async () => {
    const apiKey = getSavedClientClaudeKey();
    if (!apiKey) throw new Error("Connect your Claude account first.");
    return fetchAndStoreClaudeModels(apiKey);
  }, [fetchAndStoreClaudeModels]);

  const disconnectClaude = useCallback(() => {
    clearClaudeSession();
    setClaudeConnected(false);
    setClaudeAccountLabel(null);
    setClaudeModels(SUGGESTED_CLAUDE_MODELS);
    if (activeProvider === "claude") {
      const fallback = freeAiAvailable
        ? "free"
        : geminiAuthMode !== "none"
          ? "gemini"
          : openSourceConnected
            ? "opensource"
            : null;
      setActiveProviderState(fallback);
      setSavedActiveProvider(fallback);
    }
    window.dispatchEvent(new Event("aralin:quota-updated"));
  }, [activeProvider, freeAiAvailable, geminiAuthMode, openSourceConnected]);

  /* ---------- Open Source Cloud actions ---------- */

  const selectOpenSourcePreset = useCallback((presetId: OpenSourcePresetId) => {
    const preset = OPENSOURCE_PRESETS.find((p) => p.id === presetId);
    setOpenSourcePresetState(presetId);
    setSavedOpenSourcePreset(presetId);
    if (preset) {
      setOpenSourceBaseUrlState(preset.baseUrl);
      setSavedOpenSourceBaseUrl(preset.baseUrl);
      if (!getSavedClientOpenSourceKey()) {
        setOpenSourceModels(preset.suggestedModels);
        setOpenSourceModelState(setSavedOpenSourceModel(preset.defaultModel));
      }
    }
  }, []);

  const fetchAndStoreOpenSourceModels = useCallback(
    async (baseUrl: string, apiKey: string, presetId: OpenSourcePresetId) => {
      setLoadingModels(true);
      try {
        const res = await fetch("/api/opensource/models", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ baseUrl, apiKey }),
        });
        const data = (await res.json()) as {
          models?: DiscoveredModel[];
          error?: string;
        };
        if (!res.ok || !data.models) {
          throw new Error(
            data.error || "Could not verify Open Source provider key."
          );
        }
        const presetFallback =
          OPENSOURCE_PRESETS.find((p) => p.id === presetId)?.suggestedModels ??
          SUGGESTED_OPENSOURCE_MODELS;
        const list = data.models.length > 0 ? data.models : presetFallback;
        setOpenSourceModels(list);
        setCachedOpenSourceModels(list);

        const current = getSavedOpenSourceModel();
        if (list.length > 0 && !list.some((m) => m.id === current)) {
          const presetDefault = OPENSOURCE_PRESETS.find(
            (p) => p.id === presetId
          )?.defaultModel;
          const preferred =
            presetDefault && list.some((m) => m.id === presetDefault)
              ? presetDefault
              : list[0].id;
          setOpenSourceModelState(setSavedOpenSourceModel(preferred));
        }
        return list;
      } finally {
        setLoadingModels(false);
      }
    },
    []
  );

  const connectOpenSourceApiKey = useCallback(
    async (params: {
      preset: OpenSourcePresetId;
      baseUrl: string;
      apiKey: string;
    }) => {
      const apiKey = params.apiKey.trim();
      const baseUrl = params.baseUrl.trim() || DEFAULT_OPENSOURCE_BASE_URL;
      if (apiKey.length < 10) {
        throw new Error("Enter a valid API key for your Open Source provider.");
      }
      const list = await fetchAndStoreOpenSourceModels(
        baseUrl,
        apiKey,
        params.preset
      );
      setSavedOpenSourcePreset(params.preset);
      setSavedOpenSourceBaseUrl(baseUrl);
      setSavedClientOpenSourceKey(apiKey);
      setOpenSourcePresetState(params.preset);
      setOpenSourceBaseUrlState(baseUrl);
      setOpenSourceConnected(true);
      const presetLabel =
        OPENSOURCE_PRESETS.find((p) => p.id === params.preset)?.label ??
        "Open Source";
      setOpenSourceAccountLabel(maskKeyLabel(presetLabel, apiKey));
      selectActiveProvider("opensource");
      return list;
    },
    [fetchAndStoreOpenSourceModels, selectActiveProvider]
  );

  const refreshOpenSourceModels = useCallback(async () => {
    const apiKey = getSavedClientOpenSourceKey();
    const baseUrl = getSavedOpenSourceBaseUrl();
    const preset = getSavedOpenSourcePreset();
    if (!apiKey) throw new Error("Connect an Open Source provider key first.");
    return fetchAndStoreOpenSourceModels(baseUrl, apiKey, preset);
  }, [fetchAndStoreOpenSourceModels]);

  const disconnectOpenSource = useCallback(() => {
    clearOpenSourceSession();
    setOpenSourceConnected(false);
    setOpenSourceAccountLabel(null);
    const presetObj = OPENSOURCE_PRESETS.find((p) => p.id === openSourcePreset);
    setOpenSourceModels(
      presetObj ? presetObj.suggestedModels : SUGGESTED_OPENSOURCE_MODELS
    );
    if (activeProvider === "opensource") {
      const fallback = freeAiAvailable
        ? "free"
        : geminiAuthMode !== "none"
          ? "gemini"
          : claudeConnected
            ? "claude"
            : null;
      setActiveProviderState(fallback);
      setSavedActiveProvider(fallback);
    }
    window.dispatchEvent(new Event("aralin:quota-updated"));
  }, [
    activeProvider,
    claudeConnected,
    freeAiAvailable,
    geminiAuthMode,
    openSourcePreset,
  ]);

  /* ---------- Offline / PC Local AI actions ---------- */

  const updateLocalConfig = useCallback((patch: Partial<LocalAiConfig>) => {
    setLocalConfigState((prev) => {
      const next = { ...prev, ...patch };
      setSavedLocalAiConfig(next);
      return next;
    });
  }, []);

  const testAndLoadOllamaModels = useCallback(async (url: string) => {
    setLoadingModels(true);
    try {
      const discovered = await discoverOllamaModels(url);
      setOllamaModels(discovered);
      setLocalConfigState((prev) => {
        const next: LocalAiConfig = {
          ...prev,
          ollamaUrl: url.trim() || DEFAULT_OLLAMA_URL,
          ollamaModel:
            prev.ollamaModel && discovered.includes(prev.ollamaModel)
              ? prev.ollamaModel
              : discovered[0] ?? prev.ollamaModel,
        };
        setSavedLocalAiConfig(next);
        return next;
      });
      return discovered;
    } finally {
      setLoadingModels(false);
    }
  }, []);

  const activateLocalAi = useCallback(
    (overrideConfig?: Partial<LocalAiConfig>) => {
      if (overrideConfig) {
        updateLocalConfig(overrideConfig);
      }
      selectActiveProvider("local");
    },
    [selectActiveProvider, updateLocalConfig]
  );

  const setGeminiModel = useCallback((modelId: string) => {
    setGeminiModelState(
      setSavedGeminiModel(sanitizeModelId(modelId, DEFAULT_GEMINI_MODEL))
    );
  }, []);

  const setClaudeModel = useCallback((modelId: string) => {
    setClaudeModelState(
      setSavedClaudeModel(sanitizeModelId(modelId, DEFAULT_CLAUDE_MODEL))
    );
  }, []);

  const setOpenSourceModel = useCallback((modelId: string) => {
    setOpenSourceModelState(
      setSavedOpenSourceModel(
        sanitizeModelId(modelId, DEFAULT_OPENSOURCE_MODEL)
      )
    );
  }, []);

  const geminiConnected = geminiAuthMode !== "none";
  const connected =
    (activeProvider === "free" && freeAiAvailable) ||
    activeProvider === "local" ||
    (activeProvider === "gemini" && geminiConnected) ||
    (activeProvider === "claude" && claudeConnected) ||
    (activeProvider === "opensource" && openSourceConnected);

  const activeProviderLabel = (() => {
    if (activeProvider === "free") return "Free AI";
    if (activeProvider === "claude") return "Claude";
    if (activeProvider === "opensource") {
      return (
        OPENSOURCE_PRESETS.find((p) => p.id === openSourcePreset)?.label ??
        "Open Source"
      );
    }
    if (activeProvider === "local") return "Offline / PC";
    if (activeProvider === "gemini") return "Gemini";
    return "Not connected";
  })();

  const activeModelLabel = (() => {
    if (activeProvider === "free") return freePrimaryModel || "Gemini / Groq";
    if (activeProvider === "claude") return claudeModel;
    if (activeProvider === "opensource") return openSourceModel;
    if (activeProvider === "gemini") return geminiModel;
    if (activeProvider === "local") {
      if (localConfig.engine === "ollama") {
        return localConfig.ollamaModel || "Ollama";
      }
      return "Instant Offline";
    }
    return "Choose AI";
  })();

  return (
    <AiAccountContext.Provider
      value={{
        ready,
        activeProvider,
        connected,
        freeAiAvailable,
        freePrimaryModel,
        freeFallbackAvailable,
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
        ollamaModels,
        activeModelLabel,
        activeProviderLabel,
        loadingModels,
        googleOAuthAvailable,
        dialogOpen,
        openConnectDialog: () => setDialogOpen(true),
        closeConnectDialog: () => setDialogOpen(false),
        selectActiveProvider,
        activateFreeAi,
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
      }}
    >
      {children}
      <GeminiConnectDialog />
    </AiAccountContext.Provider>
  );
}

export function useAiAccount(): AiAccountContextValue {
  const ctx = useContext(AiAccountContext);
  if (!ctx) {
    throw new Error("useAiAccount must be used within GeminiAccountProvider");
  }
  return ctx;
}

export const useGeminiAccount = useAiAccount;
