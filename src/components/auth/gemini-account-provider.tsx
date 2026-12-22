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
  SUGGESTED_CLAUDE_MODELS,
  SUGGESTED_GEMINI_MODELS,
  sanitizeModelId,
  type AiProviderKind,
  type DiscoveredModel,
} from "@/lib/ai/provider";
import {
  checkWebGpuSupport,
  CURATED_WEBGPU_MODELS,
  DEFAULT_OLLAMA_URL,
  DEFAULT_WEBGPU_MODEL,
  discoverOllamaModels,
  type LocalAiConfig,
} from "@/lib/ai/local-ai";
import {
  clearClaudeSession,
  clearGeminiSession,
  getCachedClaudeModels,
  getCachedGeminiModels,
  getSavedActiveProvider,
  getSavedClaudeModel,
  getSavedClientClaudeKey,
  getSavedClientGeminiKey,
  getSavedGeminiModel,
  getSavedLocalAiConfig,
  getSavedOAuthSession,
  setCachedClaudeModels,
  setCachedGeminiModels,
  setSavedActiveProvider,
  setSavedClaudeModel,
  setSavedClientClaudeKey,
  setSavedClientGeminiKey,
  setSavedGeminiModel,
  setSavedLocalAiConfig,
  setSavedOAuthSession,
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
  /** Currently selected provider for generating lessons, or null if user hasn't picked/signed in yet */
  activeProvider: AiProviderKind | null;
  connected: boolean;

  // Gemini state
  geminiConnected: boolean;
  geminiAuthMode: "oauth" | "api_key" | "none";
  geminiAccountLabel: string | null;
  geminiModel: string;
  geminiModels: DiscoveredModel[];

  // Claude state
  claudeConnected: boolean;
  claudeAccountLabel: string | null;
  claudeModel: string;
  claudeModels: DiscoveredModel[];

  // Local AI state
  localConfig: LocalAiConfig;
  webGpuSupported: boolean;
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
  setGeminiModel: (modelId: string) => void;
  setClaudeModel: (modelId: string) => void;
  updateLocalConfig: (patch: Partial<LocalAiConfig>) => void;
  connectGeminiApiKey: (apiKey: string) => Promise<DiscoveredModel[]>;
  connectGeminiGoogleOAuth: () => Promise<DiscoveredModel[]>;
  refreshGeminiModels: () => Promise<DiscoveredModel[]>;
  disconnectGemini: () => void;
  connectClaudeApiKey: (apiKey: string) => Promise<DiscoveredModel[]>;
  refreshClaudeModels: () => Promise<DiscoveredModel[]>;
  disconnectClaude: () => void;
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

  const [localConfig, setLocalConfigState] = useState<LocalAiConfig>({
    engine: "webgpu",
    webGpuModel: DEFAULT_WEBGPU_MODEL,
    ollamaUrl: DEFAULT_OLLAMA_URL,
    ollamaModel: "",
  });
  const [webGpuSupported, setWebGpuSupported] = useState(false);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);

  const [loadingModels, setLoadingModels] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    const hasGpu = checkWebGpuSupport();
    setWebGpuSupported(hasGpu);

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

    const savedLocal = getSavedLocalAiConfig();
    if (!hasGpu && savedLocal.engine === "webgpu") {
      setLocalConfigState({ ...savedLocal, engine: "extractive" });
    } else {
      setLocalConfigState(savedLocal);
    }

    const savedActive = getSavedActiveProvider();
    if (savedActive === "gemini" && gReady) {
      setActiveProviderState("gemini");
    } else if (savedActive === "claude" && cReady) {
      setActiveProviderState("claude");
    } else if (savedActive === "local") {
      setActiveProviderState("local");
    } else if (gReady) {
      setActiveProviderState("gemini");
      setSavedActiveProvider("gemini");
    } else if (cReady) {
      setActiveProviderState("claude");
      setSavedActiveProvider("claude");
    } else {
      setActiveProviderState(null);
    }

    setReady(true);
  }, []);

  const selectActiveProvider = useCallback((provider: AiProviderKind) => {
    setActiveProviderState(provider);
    setSavedActiveProvider(provider);
    window.dispatchEvent(new Event("aralin:quota-updated"));
  }, []);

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
  }, [fetchAndStoreGeminiModels, googleClientId, googleOAuthAvailable, selectActiveProvider]);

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
      const fallback = claudeConnected ? "claude" : null;
      setActiveProviderState(fallback);
      setSavedActiveProvider(fallback);
    }
    window.dispatchEvent(new Event("aralin:quota-updated"));
  }, [activeProvider, claudeConnected]);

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
      const fallback = geminiAuthMode !== "none" ? "gemini" : null;
      setActiveProviderState(fallback);
      setSavedActiveProvider(fallback);
    }
    window.dispatchEvent(new Event("aralin:quota-updated"));
  }, [activeProvider, geminiAuthMode]);

  /* ---------- Local AI actions ---------- */

  const updateLocalConfig = useCallback((patch: Partial<LocalAiConfig>) => {
    setLocalConfigState((prev) => {
      const next = { ...prev, ...patch };
      setSavedLocalAiConfig(next);
      return next;
    });
  }, []);

  const testAndLoadOllamaModels = useCallback(
    async (url: string) => {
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
    },
    []
  );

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

  const geminiConnected = geminiAuthMode !== "none";
  const connected =
    activeProvider === "local" ||
    (activeProvider === "gemini" && geminiConnected) ||
    (activeProvider === "claude" && claudeConnected);

  const activeProviderLabel =
    activeProvider === "claude"
      ? "Claude"
      : activeProvider === "local"
        ? "Local AI"
        : activeProvider === "gemini"
          ? "Gemini"
          : "Not connected";

  const activeModelLabel = (() => {
    if (activeProvider === "claude") return claudeModel;
    if (activeProvider === "gemini") return geminiModel;
    if (activeProvider === "local") {
      if (localConfig.engine === "ollama") {
        return localConfig.ollamaModel || "Ollama";
      }
      if (localConfig.engine === "webgpu" && webGpuSupported) {
        const found = CURATED_WEBGPU_MODELS.find(
          (m) => m.id === localConfig.webGpuModel
        );
        return found ? found.label.split(" (")[0] : "WebGPU AI";
      }
      return "Instant Local";
    }
    return "Choose AI";
  })();

  return (
    <AiAccountContext.Provider
      value={{
        ready,
        activeProvider,
        connected,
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
        activeModelLabel,
        activeProviderLabel,
        loadingModels,
        googleOAuthAvailable,
        dialogOpen,
        openConnectDialog: () => setDialogOpen(true),
        closeConnectDialog: () => setDialogOpen(false),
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
