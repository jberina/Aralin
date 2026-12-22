"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  DEFAULT_GEMINI_MODEL,
  SUGGESTED_GEMINI_MODELS,
  sanitizeModelId,
  type DiscoveredGeminiModel,
} from "@/lib/ai/provider";
import {
  clearAllGeminiSession,
  getCachedGeminiModels,
  getSavedClientGeminiKey,
  getSavedGeminiModel,
  getSavedOAuthSession,
  setCachedGeminiModels,
  setSavedClientGeminiKey,
  setSavedGeminiModel,
  setSavedOAuthSession,
} from "@/lib/ai/client-key";
import { GeminiConnectDialog } from "./gemini-connect-dialog";

export type GeminiAuthMode = "oauth" | "api_key" | "none";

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

interface GeminiAccountContextValue {
  ready: boolean;
  connected: boolean;
  authMode: GeminiAuthMode;
  accountLabel: string | null;
  selectedModel: string;
  models: DiscoveredGeminiModel[];
  loadingModels: boolean;
  googleOAuthAvailable: boolean;
  dialogOpen: boolean;
  openConnectDialog: () => void;
  closeConnectDialog: () => void;
  setSelectedModel: (modelId: string) => void;
  connectWithApiKey: (apiKey: string) => Promise<DiscoveredGeminiModel[]>;
  connectWithGoogleOAuth: () => Promise<DiscoveredGeminiModel[]>;
  refreshModels: () => Promise<DiscoveredGeminiModel[]>;
  disconnect: () => void;
}

const GeminiAccountContext = createContext<GeminiAccountContextValue | null>(
  null
);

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

function maskKeyLabel(key: string): string {
  const clean = key.trim();
  if (clean.length <= 8) return "Gemini account";
  return `Key ••••${clean.slice(-4)}`;
}

export function GeminiAccountProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";
  const googleOAuthAvailable = googleClientId.length > 10;

  const [ready, setReady] = useState(false);
  const [authMode, setAuthMode] = useState<GeminiAuthMode>("none");
  const [accountLabel, setAccountLabel] = useState<string | null>(null);
  const [selectedModel, setSelectedModelState] = useState<string>(
    DEFAULT_GEMINI_MODEL
  );
  const [models, setModels] = useState<DiscoveredGeminiModel[]>(
    SUGGESTED_GEMINI_MODELS
  );
  const [loadingModels, setLoadingModels] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  const hydrateFromStorage = useCallback(() => {
    const oauth = getSavedOAuthSession();
    const apiKey = getSavedClientGeminiKey();
    const savedModel = getSavedGeminiModel();
    const cached = getCachedGeminiModels();

    setSelectedModelState(savedModel);
    if (cached.length > 0) {
      setModels(cached);
    }

    if (oauth?.accessToken) {
      setAuthMode("oauth");
      setAccountLabel(oauth.email || oauth.name || "Google Gemini account");
    } else if (apiKey) {
      setAuthMode("api_key");
      setAccountLabel(maskKeyLabel(apiKey));
    } else {
      setAuthMode("none");
      setAccountLabel(null);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    hydrateFromStorage();
  }, [hydrateFromStorage]);

  const fetchAndStoreModels = useCallback(
    async (payload: {
      apiKey?: string;
      oauthToken?: string;
    }): Promise<DiscoveredGeminiModel[]> => {
      setLoadingModels(true);
      try {
        const res = await fetch("/api/gemini/models", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          models?: DiscoveredGeminiModel[];
          error?: string;
        };
        if (!res.ok || !data.models) {
          throw new Error(
            data.error || "Could not verify your Gemini account."
          );
        }

        const resolvedModels =
          data.models.length > 0 ? data.models : SUGGESTED_GEMINI_MODELS;
        setModels(resolvedModels);
        setCachedGeminiModels(resolvedModels);

        // If current selected model isn't in the account's list and was default, pick the top model
        const current = getSavedGeminiModel();
        if (
          resolvedModels.length > 0 &&
          !resolvedModels.some((m) => m.id === current) &&
          current === DEFAULT_GEMINI_MODEL
        ) {
          const best = setSavedGeminiModel(resolvedModels[0].id);
          setSelectedModelState(best);
        }

        return resolvedModels;
      } finally {
        setLoadingModels(false);
      }
    },
    []
  );

  const connectWithApiKey = useCallback(
    async (rawKey: string): Promise<DiscoveredGeminiModel[]> => {
      const apiKey = rawKey.trim();
      if (apiKey.length < 15) {
        throw new Error(
          "Enter a valid Gemini API key from Google AI Studio (starts with AIza...)."
        );
      }

      const discovered = await fetchAndStoreModels({ apiKey });
      setSavedOAuthSession(null);
      setSavedClientGeminiKey(apiKey);
      setAuthMode("api_key");
      setAccountLabel(maskKeyLabel(apiKey));
      window.dispatchEvent(new Event("aralin:quota-updated"));
      return discovered;
    },
    [fetchAndStoreModels]
  );

  const connectWithGoogleOAuth = useCallback(async (): Promise<
    DiscoveredGeminiModel[]
  > => {
    if (!googleOAuthAvailable) {
      throw new Error(
        "Google OAuth client ID is not configured on this deployment. Connect using your Google AI Studio Gemini key instead."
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

    // Fetch user email/name for display
    let email: string | undefined;
    let name: string | undefined;
    try {
      const profileRes = await fetch(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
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

    const discovered = await fetchAndStoreModels({ oauthToken: accessToken });
    setSavedClientGeminiKey("");
    setSavedOAuthSession({
      accessToken,
      expiresAt: Date.now() + Math.max(300, expiresInSec - 60) * 1000,
      email,
      name,
    });
    setAuthMode("oauth");
    setAccountLabel(email || name || "Google Gemini account");
    window.dispatchEvent(new Event("aralin:quota-updated"));
    return discovered;
  }, [fetchAndStoreModels, googleClientId, googleOAuthAvailable]);

  const refreshModels = useCallback(async () => {
    const oauth = getSavedOAuthSession();
    const apiKey = getSavedClientGeminiKey();
    if (oauth?.accessToken) {
      return fetchAndStoreModels({ oauthToken: oauth.accessToken });
    }
    if (apiKey) {
      return fetchAndStoreModels({ apiKey });
    }
    throw new Error("Connect your Gemini account first.");
  }, [fetchAndStoreModels]);

  const setSelectedModel = useCallback((modelId: string) => {
    const clean = setSavedGeminiModel(sanitizeModelId(modelId));
    setSelectedModelState(clean);
  }, []);

  const disconnect = useCallback(() => {
    clearAllGeminiSession();
    setAuthMode("none");
    setAccountLabel(null);
    setModels(SUGGESTED_GEMINI_MODELS);
    window.dispatchEvent(new Event("aralin:quota-updated"));
  }, []);

  const connected = authMode !== "none";

  return (
    <GeminiAccountContext.Provider
      value={{
        ready,
        connected,
        authMode,
        accountLabel,
        selectedModel,
        models,
        loadingModels,
        googleOAuthAvailable,
        dialogOpen,
        openConnectDialog: () => setDialogOpen(true),
        closeConnectDialog: () => setDialogOpen(false),
        setSelectedModel,
        connectWithApiKey,
        connectWithGoogleOAuth,
        refreshModels,
        disconnect,
      }}
    >
      {children}
      <GeminiConnectDialog />
    </GeminiAccountContext.Provider>
  );
}

export function useGeminiAccount(): GeminiAccountContextValue {
  const ctx = useContext(GeminiAccountContext);
  if (!ctx) {
    throw new Error(
      "useGeminiAccount must be used within GeminiAccountProvider"
    );
  }
  return ctx;
}
