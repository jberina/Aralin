import {
  DEFAULT_GEMINI_MODEL,
  sanitizeModelId,
  type DiscoveredGeminiModel,
} from "./provider";

const KEY_API = "aralin-gemini-api-key";
const KEY_OAUTH = "aralin-gemini-oauth";
const KEY_MODEL = "aralin-gemini-model";
const KEY_MODELS_CACHE = "aralin-gemini-models-cache";

export interface StoredOAuthSession {
  accessToken: string;
  expiresAt: number;
  email?: string;
  name?: string;
}

export function getSavedClientGeminiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(KEY_API)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function setSavedClientGeminiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      window.localStorage.removeItem(KEY_API);
    } else {
      window.localStorage.setItem(KEY_API, trimmed);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function getSavedOAuthSession(): StoredOAuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY_OAUTH);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredOAuthSession;
    if (!parsed.accessToken || Date.now() >= parsed.expiresAt) {
      window.localStorage.removeItem(KEY_OAUTH);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setSavedOAuthSession(session: StoredOAuthSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      window.localStorage.removeItem(KEY_OAUTH);
    } else {
      window.localStorage.setItem(KEY_OAUTH, JSON.stringify(session));
    }
  } catch {
    // Ignore storage restriction
  }
}

export function getSavedGeminiModel(): string {
  if (typeof window === "undefined") return DEFAULT_GEMINI_MODEL;
  try {
    const stored = window.localStorage.getItem(KEY_MODEL);
    return sanitizeModelId(stored);
  } catch {
    return DEFAULT_GEMINI_MODEL;
  }
}

export function setSavedGeminiModel(modelId: string): string {
  const clean = sanitizeModelId(modelId);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY_MODEL, clean);
    } catch {
      // Ignore storage restriction
    }
  }
  return clean;
}

export function getCachedGeminiModels(): DiscoveredGeminiModel[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY_MODELS_CACHE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiscoveredGeminiModel[]) : [];
  } catch {
    return [];
  }
}

export function setCachedGeminiModels(models: DiscoveredGeminiModel[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY_MODELS_CACHE, JSON.stringify(models));
  } catch {
    // Ignore storage restriction
  }
}

export function clearAllGeminiSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY_API);
    window.localStorage.removeItem(KEY_OAUTH);
    window.localStorage.removeItem(KEY_MODELS_CACHE);
  } catch {
    // Ignore storage restriction
  }
}

export function getAiRequestHeaders(
  base?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = { ...(base ?? {}) };
  const oauth = getSavedOAuthSession();
  const clientKey = getSavedClientGeminiKey();
  const model = getSavedGeminiModel();

  if (oauth?.accessToken) {
    headers["x-gemini-oauth-token"] = oauth.accessToken;
  } else if (clientKey) {
    headers["x-gemini-api-key"] = clientKey;
  }

  if (model) {
    headers["x-gemini-model"] = model;
  }

  return headers;
}
