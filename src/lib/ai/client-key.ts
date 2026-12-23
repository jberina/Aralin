import {
  DEFAULT_CLAUDE_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENSOURCE_BASE_URL,
  DEFAULT_OPENSOURCE_MODEL,
  sanitizeModelId,
  type AiProviderKind,
  type DiscoveredModel,
  type LocalAiEngine,
  type OpenSourcePresetId,
} from "./provider";
import {
  DEFAULT_OLLAMA_URL,
  DEFAULT_WEBGPU_MODEL,
  type LocalAiConfig,
} from "./local-ai";

const KEY_ACTIVE_PROVIDER = "aralin-active-ai-provider";
const KEY_GEMINI_API = "aralin-gemini-api-key";
const KEY_GEMINI_OAUTH = "aralin-gemini-oauth";
const KEY_GEMINI_MODEL = "aralin-gemini-model";
const KEY_GEMINI_CACHE = "aralin-gemini-models-cache";

const KEY_CLAUDE_API = "aralin-claude-api-key";
const KEY_CLAUDE_MODEL = "aralin-claude-model";
const KEY_CLAUDE_CACHE = "aralin-claude-models-cache";

const KEY_OS_PRESET = "aralin-opensource-preset";
const KEY_OS_BASE_URL = "aralin-opensource-base-url";
const KEY_OS_API = "aralin-opensource-api-key";
const KEY_OS_MODEL = "aralin-opensource-model";
const KEY_OS_CACHE = "aralin-opensource-models-cache";

const KEY_LOCAL_CONFIG = "aralin-local-ai-config";

export interface StoredOAuthSession {
  accessToken: string;
  expiresAt: number;
  email?: string;
  name?: string;
}

function safeGet(key: string): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function safeSet(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    if (!value) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage restriction
  }
}

export function getSavedActiveProvider(): AiProviderKind | null {
  const val = safeGet(KEY_ACTIVE_PROVIDER);
  if (
    val === "gemini" ||
    val === "claude" ||
    val === "opensource" ||
    val === "local"
  ) {
    return val;
  }
  return null;
}

export function setSavedActiveProvider(provider: AiProviderKind | null): void {
  safeSet(KEY_ACTIVE_PROVIDER, provider ?? "");
}

/* ---------- Gemini ---------- */

export function getSavedClientGeminiKey(): string {
  return safeGet(KEY_GEMINI_API).trim();
}

export function setSavedClientGeminiKey(key: string): void {
  safeSet(KEY_GEMINI_API, key.trim());
}

export function getSavedOAuthSession(): StoredOAuthSession | null {
  const raw = safeGet(KEY_GEMINI_OAUTH);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredOAuthSession;
    if (!parsed.accessToken || Date.now() >= parsed.expiresAt) {
      safeSet(KEY_GEMINI_OAUTH, "");
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setSavedOAuthSession(session: StoredOAuthSession | null): void {
  safeSet(KEY_GEMINI_OAUTH, session ? JSON.stringify(session) : "");
}

export function getSavedGeminiModel(): string {
  return sanitizeModelId(safeGet(KEY_GEMINI_MODEL), DEFAULT_GEMINI_MODEL);
}

export function setSavedGeminiModel(modelId: string): string {
  const clean = sanitizeModelId(modelId, DEFAULT_GEMINI_MODEL);
  safeSet(KEY_GEMINI_MODEL, clean);
  return clean;
}

export function getCachedGeminiModels(): DiscoveredModel[] {
  const raw = safeGet(KEY_GEMINI_CACHE);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiscoveredModel[]) : [];
  } catch {
    return [];
  }
}

export function setCachedGeminiModels(models: DiscoveredModel[]): void {
  safeSet(KEY_GEMINI_CACHE, JSON.stringify(models));
}

export function clearGeminiSession(): void {
  safeSet(KEY_GEMINI_API, "");
  safeSet(KEY_GEMINI_OAUTH, "");
  safeSet(KEY_GEMINI_CACHE, "");
}

/* ---------- Claude ---------- */

export function getSavedClientClaudeKey(): string {
  return safeGet(KEY_CLAUDE_API).trim();
}

export function setSavedClientClaudeKey(key: string): void {
  safeSet(KEY_CLAUDE_API, key.trim());
}

export function getSavedClaudeModel(): string {
  return sanitizeModelId(safeGet(KEY_CLAUDE_MODEL), DEFAULT_CLAUDE_MODEL);
}

export function setSavedClaudeModel(modelId: string): string {
  const clean = sanitizeModelId(modelId, DEFAULT_CLAUDE_MODEL);
  safeSet(KEY_CLAUDE_MODEL, clean);
  return clean;
}

export function getCachedClaudeModels(): DiscoveredModel[] {
  const raw = safeGet(KEY_CLAUDE_CACHE);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiscoveredModel[]) : [];
  } catch {
    return [];
  }
}

export function setCachedClaudeModels(models: DiscoveredModel[]): void {
  safeSet(KEY_CLAUDE_CACHE, JSON.stringify(models));
}

export function clearClaudeSession(): void {
  safeSet(KEY_CLAUDE_API, "");
  safeSet(KEY_CLAUDE_CACHE, "");
}

/* ---------- Open Source Cloud (Groq / OpenRouter / DeepSeek / Custom) ---------- */

export function getSavedOpenSourcePreset(): OpenSourcePresetId {
  const val = safeGet(KEY_OS_PRESET);
  if (
    val === "groq" ||
    val === "openrouter" ||
    val === "deepseek" ||
    val === "custom"
  ) {
    return val;
  }
  return "groq";
}

export function setSavedOpenSourcePreset(preset: OpenSourcePresetId): void {
  safeSet(KEY_OS_PRESET, preset);
}

export function getSavedOpenSourceBaseUrl(): string {
  return safeGet(KEY_OS_BASE_URL).trim() || DEFAULT_OPENSOURCE_BASE_URL;
}

export function setSavedOpenSourceBaseUrl(url: string): void {
  safeSet(KEY_OS_BASE_URL, url.trim() || DEFAULT_OPENSOURCE_BASE_URL);
}

export function getSavedClientOpenSourceKey(): string {
  return safeGet(KEY_OS_API).trim();
}

export function setSavedClientOpenSourceKey(key: string): void {
  safeSet(KEY_OS_API, key.trim());
}

export function getSavedOpenSourceModel(): string {
  return sanitizeModelId(safeGet(KEY_OS_MODEL), DEFAULT_OPENSOURCE_MODEL);
}

export function setSavedOpenSourceModel(modelId: string): string {
  const clean = sanitizeModelId(modelId, DEFAULT_OPENSOURCE_MODEL);
  safeSet(KEY_OS_MODEL, clean);
  return clean;
}

export function getCachedOpenSourceModels(): DiscoveredModel[] {
  const raw = safeGet(KEY_OS_CACHE);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiscoveredModel[]) : [];
  } catch {
    return [];
  }
}

export function setCachedOpenSourceModels(models: DiscoveredModel[]): void {
  safeSet(KEY_OS_CACHE, JSON.stringify(models));
}

export function clearOpenSourceSession(): void {
  safeSet(KEY_OS_API, "");
  safeSet(KEY_OS_CACHE, "");
}

/* ---------- Local AI ---------- */

export function getSavedLocalAiConfig(): LocalAiConfig {
  const fallback: LocalAiConfig = {
    engine: "webgpu",
    webGpuModel: DEFAULT_WEBGPU_MODEL,
    ollamaUrl: DEFAULT_OLLAMA_URL,
    ollamaModel: "",
  };
  const raw = safeGet(KEY_LOCAL_CONFIG);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<LocalAiConfig>;
    const engine: LocalAiEngine =
      parsed.engine === "ollama" ||
      parsed.engine === "extractive" ||
      parsed.engine === "webgpu"
        ? parsed.engine
        : "webgpu";
    return {
      engine,
      webGpuModel: parsed.webGpuModel?.trim() || DEFAULT_WEBGPU_MODEL,
      ollamaUrl: parsed.ollamaUrl?.trim() || DEFAULT_OLLAMA_URL,
      ollamaModel: parsed.ollamaModel?.trim() || "",
    };
  } catch {
    return fallback;
  }
}

export function setSavedLocalAiConfig(config: LocalAiConfig): void {
  safeSet(KEY_LOCAL_CONFIG, JSON.stringify(config));
}

/* ---------- Unified Request Headers ---------- */

export function getAiRequestHeaders(
  base?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = { ...(base ?? {}) };
  const active = getSavedActiveProvider();

  if (active === "local") {
    headers["x-ai-provider"] = "local";
    return headers;
  }

  if (active === "opensource") {
    const osKey = getSavedClientOpenSourceKey();
    headers["x-ai-provider"] = "opensource";
    if (osKey) headers["x-opensource-api-key"] = osKey;
    headers["x-opensource-base-url"] = getSavedOpenSourceBaseUrl();
    headers["x-ai-model"] = getSavedOpenSourceModel();
    return headers;
  }

  if (active === "claude") {
    const claudeKey = getSavedClientClaudeKey();
    headers["x-ai-provider"] = "claude";
    if (claudeKey) headers["x-claude-api-key"] = claudeKey;
    headers["x-ai-model"] = getSavedClaudeModel();
    return headers;
  }

  // Default to Gemini when active or fallback
  const oauth = getSavedOAuthSession();
  const geminiKey = getSavedClientGeminiKey();
  if (active === "gemini" || oauth?.accessToken || geminiKey) {
    headers["x-ai-provider"] = "gemini";
    if (oauth?.accessToken) {
      headers["x-gemini-oauth-token"] = oauth.accessToken;
    } else if (geminiKey) {
      headers["x-gemini-api-key"] = geminiKey;
    }
    headers["x-ai-model"] = getSavedGeminiModel();
    headers["x-gemini-model"] = getSavedGeminiModel();
  }

  return headers;
}
