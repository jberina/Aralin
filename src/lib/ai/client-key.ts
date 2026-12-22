const CLIENT_GEMINI_KEY_STORAGE = "aralin-gemini-api-key";

export function getSavedClientGeminiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CLIENT_GEMINI_KEY_STORAGE)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function setSavedClientGeminiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      window.localStorage.removeItem(CLIENT_GEMINI_KEY_STORAGE);
    } else {
      window.localStorage.setItem(CLIENT_GEMINI_KEY_STORAGE, trimmed);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function getAiRequestHeaders(base?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(base ?? {}) };
  const clientKey = getSavedClientGeminiKey();
  if (clientKey) {
    headers["x-gemini-api-key"] = clientKey;
  }
  return headers;
}
