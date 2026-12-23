import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createAnthropic } from "@ai-sdk/anthropic";

export type CloudProviderKind = "gemini" | "claude" | "opensource";
export type AiProviderKind = "gemini" | "claude" | "opensource" | "local";
export type LocalAiEngine = "webgpu" | "ollama" | "extractive";
export type OpenSourcePresetId = "groq" | "openrouter" | "deepseek" | "custom";

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
export const DEFAULT_CLAUDE_MODEL = "claude-sonnet-4-20250514";
export const DEFAULT_OPENSOURCE_BASE_URL = "https://api.groq.com/openai/v1";
export const DEFAULT_OPENSOURCE_MODEL = "llama-3.3-70b-versatile";

export interface OpenSourcePreset {
  id: OpenSourcePresetId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  keyHint: string;
  keyUrl: string;
  description: string;
  suggestedModels: DiscoveredModel[];
}

export interface CloudAuthCredentials {
  provider: CloudProviderKind;
  geminiApiKey?: string | null;
  geminiOAuthToken?: string | null;
  claudeApiKey?: string | null;
  openSourceApiKey?: string | null;
  openSourceBaseUrl?: string | null;
  model?: string | null;
}

export interface DiscoveredModel {
  id: string;
  displayName: string;
  description: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  provider: CloudProviderKind;
}

export const SUGGESTED_GEMINI_MODELS: DiscoveredModel[] = [
  {
    id: "gemini-2.5-flash",
    displayName: "Gemini 2.5 Flash",
    description: "Fast, well-balanced reasoning for summaries, flashcards, and quizzes.",
    provider: "gemini",
  },
  {
    id: "gemini-2.5-pro",
    displayName: "Gemini 2.5 Pro",
    description: "Deep reasoning for dense technical papers and complex exams.",
    provider: "gemini",
  },
  {
    id: "gemini-2.5-flash-lite",
    displayName: "Gemini 2.5 Flash-Lite",
    description: "Lightweight and rapid generation for quick notes.",
    provider: "gemini",
  },
  {
    id: "gemini-2.0-flash",
    displayName: "Gemini 2.0 Flash",
    description: "Reliable multimodal model with fast responses.",
    provider: "gemini",
  },
];

export const SUGGESTED_CLAUDE_MODELS: DiscoveredModel[] = [
  {
    id: "claude-sonnet-4-20250514",
    displayName: "Claude Sonnet 4",
    description: "Balanced academic synthesis, clear citations, and strong Filipino/English fluency.",
    provider: "claude",
  },
  {
    id: "claude-opus-4-20250514",
    displayName: "Claude Opus 4",
    description: "Deepest reasoning for dense research papers and complex rubrics.",
    provider: "claude",
  },
  {
    id: "claude-3-7-sonnet-20250219",
    displayName: "Claude 3.7 Sonnet",
    description: "High-precision writing and structured study breakdowns.",
    provider: "claude",
  },
  {
    id: "claude-3-5-haiku-20241022",
    displayName: "Claude 3.5 Haiku",
    description: "Fast, low-cost generation for quick lecture notes and flashcards.",
    provider: "claude",
  },
];

export const OPENSOURCE_PRESETS: OpenSourcePreset[] = [
  {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    keyHint: "gsk_...",
    keyUrl: "https://console.groq.com/keys",
    description: "Free tier available. Runs 70B open-source models at ultra-fast speeds, ideal for mobile.",
    suggestedModels: [
      {
        id: "llama-3.3-70b-versatile",
        displayName: "Llama 3.3 70B Versatile",
        description: "Flagship 70B open-weight model with crisp summaries and multilingual fluency.",
        provider: "opensource",
      },
      {
        id: "qwen/qwen3-32b",
        displayName: "Qwen 3 32B",
        description: "Strong reasoning and Filipino/English academic synthesis.",
        provider: "opensource",
      },
      {
        id: "deepseek-r1-distill-llama-70b",
        displayName: "DeepSeek-R1 Distill Llama 70B",
        description: "Deep analytical reasoning for STEM derivations and rubrics.",
        provider: "opensource",
      },
      {
        id: "llama-3.1-8b-instant",
        displayName: "Llama 3.1 8B Instant",
        description: "Near-instant lightweight generation for quick study decks.",
        provider: "opensource",
      },
    ],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
    keyHint: "sk-or-v1-...",
    keyUrl: "https://openrouter.ai/keys",
    description: "One key unlocks free (:free) and paid open-weight models including DeepSeek, Qwen 3, Llama 3.3, and Gemma 3.",
    suggestedModels: [
      {
        id: "meta-llama/llama-3.3-70b-instruct:free",
        displayName: "Llama 3.3 70B Instruct (Free)",
        description: "Free-tier 70B open-weight model for balanced study materials.",
        provider: "opensource",
      },
      {
        id: "deepseek/deepseek-r1:free",
        displayName: "DeepSeek R1 (Free)",
        description: "Frontier open-source reasoning model for complex coursework.",
        provider: "opensource",
      },
      {
        id: "qwen/qwen3-235b-a22b:free",
        displayName: "Qwen 3 235B A22B (Free)",
        description: "Massive MoE open-weight model with strong multilingual quality.",
        provider: "opensource",
      },
      {
        id: "google/gemma-3-27b-it:free",
        displayName: "Gemma 3 27B IT (Free)",
        description: "Clean academic prose and concise flashcards.",
        provider: "opensource",
      },
      {
        id: "deepseek/deepseek-chat-v3-0324",
        displayName: "DeepSeek V3",
        description: "Fast, high-precision open-weight flagship.",
        provider: "opensource",
      },
    ],
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    keyHint: "sk-...",
    keyUrl: "https://platform.deepseek.com/api_keys",
    description: "Direct access to DeepSeek-V3 and DeepSeek-R1 open-weight models.",
    suggestedModels: [
      {
        id: "deepseek-chat",
        displayName: "DeepSeek-V3 (Chat)",
        description: "Fast, accurate summaries, flashcards, and rubric grading.",
        provider: "opensource",
      },
      {
        id: "deepseek-reasoner",
        displayName: "DeepSeek-R1 (Reasoner)",
        description: "Extended chain-of-thought reasoning for dense technical readings.",
        provider: "opensource",
      },
    ],
  },
  {
    id: "custom",
    label: "Custom URL",
    baseUrl: "https://api.together.xyz/v1",
    defaultModel: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    keyHint: "API key...",
    keyUrl: "https://api.together.xyz/settings/api-keys",
    description: "Connect Together AI, Fireworks, Cerebras, Hugging Face, or any OpenAI-compatible open-source server.",
    suggestedModels: [
      {
        id: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
        displayName: "Llama 3.3 70B Turbo",
        description: "High-speed 70B open-source model.",
        provider: "opensource",
      },
      {
        id: "Qwen/Qwen2.5-72B-Instruct-Turbo",
        displayName: "Qwen 2.5 72B Instruct",
        description: "Strong multilingual academic synthesis.",
        provider: "opensource",
      },
    ],
  },
];

export const SUGGESTED_OPENSOURCE_MODELS: DiscoveredModel[] =
  OPENSOURCE_PRESETS[0].suggestedModels;

export function sanitizeModelId(
  raw?: string | null,
  fallback: string = DEFAULT_GEMINI_MODEL
): string {
  const trimmed = raw?.trim().replace(/^models\//i, "") ?? "";
  if (trimmed && /^[a-zA-Z0-9._:/@-]{2,120}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

/**
 * Validates and normalizes an OpenAI-compatible base URL.
 * Allows HTTPS endpoints (and localhost/127.0.0.1 HTTP for dev) while blocking cloud metadata IPs.
 */
export function sanitizeOpenSourceBaseUrl(raw?: string | null): string {
  const candidate = raw?.trim().replace(/\/+$/, "") || DEFAULT_OPENSOURCE_BASE_URL;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === "localhost" || host === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
      throw new Error("Open Source endpoint must use HTTPS.");
    }
    if (
      host === "169.254.169.254" ||
      host === "metadata.google.internal" ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      throw new Error("Private network endpoints are not allowed on the cloud proxy. Use Local AI -> Ollama instead.");
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
  } catch (err) {
    if (err instanceof Error && err.message.includes("not allowed")) {
      throw err;
    }
    throw new Error("Enter a valid HTTPS OpenAI-compatible API URL (e.g. https://api.groq.com/openai/v1).");
  }
}

export function resolveGeminiApiKey(overrideApiKey?: string | null): string | null {
  const candidates = [
    overrideApiKey,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
  ];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed && trimmed.length >= 10) {
      return trimmed;
    }
  }
  return null;
}

export function resolveClaudeApiKey(overrideApiKey?: string | null): string | null {
  const candidates = [overrideApiKey, process.env.ANTHROPIC_API_KEY];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed && trimmed.length >= 15) {
      return trimmed;
    }
  }
  return null;
}

export function resolveOpenSourceApiKey(overrideApiKey?: string | null): string | null {
  const candidates = [
    overrideApiKey,
    process.env.GROQ_API_KEY,
    process.env.OPENROUTER_API_KEY,
  ];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed && trimmed.length >= 10) {
      return trimmed;
    }
  }
  return null;
}

export function isCloudCredentialsValid(creds?: CloudAuthCredentials): boolean {
  if (!creds) {
    return (
      resolveGeminiApiKey() !== null ||
      resolveClaudeApiKey() !== null ||
      resolveOpenSourceApiKey() !== null
    );
  }
  if (creds.provider === "claude") {
    return resolveClaudeApiKey(creds.claudeApiKey) !== null;
  }
  if (creds.provider === "opensource") {
    return resolveOpenSourceApiKey(creds.openSourceApiKey) !== null;
  }
  const oauth = creds.geminiOAuthToken?.trim() ?? "";
  if (oauth.length >= 20) return true;
  return resolveGeminiApiKey(creds.geminiApiKey) !== null;
}

export function extractCloudCredentialsFromHeaders(
  headers: Headers
): {
  requestedProvider: AiProviderKind;
  cloud: CloudAuthCredentials;
} {
  const rawProvider = headers.get("x-ai-provider")?.trim().toLowerCase();
  const claudeApiKey = headers.get("x-claude-api-key")?.trim() || null;
  const geminiApiKey = headers.get("x-gemini-api-key")?.trim() || null;
  const geminiOAuthToken = headers.get("x-gemini-oauth-token")?.trim() || null;
  const openSourceApiKey = headers.get("x-opensource-api-key")?.trim() || null;
  const openSourceBaseUrl = headers.get("x-opensource-base-url")?.trim() || null;
  const model =
    headers.get("x-ai-model")?.trim() ||
    headers.get("x-gemini-model")?.trim() ||
    null;

  if (rawProvider === "local") {
    return {
      requestedProvider: "local",
      cloud: { provider: "gemini", model },
    };
  }

  if (
    rawProvider === "opensource" ||
    (!rawProvider && Boolean(openSourceApiKey) && !geminiApiKey && !geminiOAuthToken && !claudeApiKey)
  ) {
    return {
      requestedProvider: "opensource",
      cloud: {
        provider: "opensource",
        openSourceApiKey,
        openSourceBaseUrl,
        model,
      },
    };
  }

  const cloudProvider: CloudProviderKind =
    rawProvider === "claude" ||
    (!rawProvider && Boolean(claudeApiKey) && !geminiApiKey && !geminiOAuthToken)
      ? "claude"
      : "gemini";

  return {
    requestedProvider: cloudProvider,
    cloud: {
      provider: cloudProvider,
      geminiApiKey,
      geminiOAuthToken,
      claudeApiKey,
      model,
    },
  };
}

/**
 * Creates a Vercel AI SDK model for Gemini or Claude accepting ANY valid model ID.
 */
export function getStudyModel(creds: CloudAuthCredentials) {
  if (creds.provider === "claude") {
    const apiKey = resolveClaudeApiKey(creds.claudeApiKey);
    const modelId = sanitizeModelId(creds.model, DEFAULT_CLAUDE_MODEL);
    const provider = createAnthropic(apiKey ? { apiKey } : {});
    return provider(modelId);
  }

  const modelId = sanitizeModelId(creds.model, DEFAULT_GEMINI_MODEL);
  const oauth = creds.geminiOAuthToken?.trim() ?? "";
  if (oauth.length >= 20) {
    const provider = createGoogleGenerativeAI({
      apiKey: "oauth-bearer",
      headers: {
        Authorization: `Bearer ${oauth}`,
      },
    });
    return provider(modelId);
  }

  const apiKey = resolveGeminiApiKey(creds.geminiApiKey);
  const provider = createGoogleGenerativeAI(apiKey ? { apiKey } : {});
  return provider(modelId);
}

/**
 * Queries Google's official Generative Language API for all models accessible
 * by the user's Gemini account.
 */
export async function fetchAvailableGeminiModels(creds: {
  apiKey?: string | null;
  oauthToken?: string | null;
}): Promise<DiscoveredModel[]> {
  const oauth = creds.oauthToken?.trim() ?? "";
  const apiKey = resolveGeminiApiKey(creds.apiKey);
  if (oauth.length < 20 && !apiKey) {
    throw new Error("Connect your Gemini account first to load available models.");
  }

  const allModels: DiscoveredModel[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 4; page++) {
    const url = new URL(
      "https://generativelanguage.googleapis.com/v1beta/models"
    );
    url.searchParams.set("pageSize", "100");
    if (pageToken) {
      url.searchParams.set("pageToken", pageToken);
    }

    const fetchHeaders: Record<string, string> = {};
    if (oauth.length >= 20) {
      fetchHeaders.Authorization = `Bearer ${oauth}`;
    } else if (apiKey) {
      url.searchParams.set("key", apiKey);
    }

    const res = await fetch(url.toString(), {
      method: "GET",
      headers: fetchHeaders,
      cache: "no-store",
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      const apiMsg =
        errBody?.error?.message ||
        (res.status === 401 || res.status === 403
          ? "Your Gemini credentials were rejected. Check your key or sign in again."
          : `Google Gemini API returned status ${res.status}.`);
      throw new Error(apiMsg);
    }

    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        description?: string;
        inputTokenLimit?: number;
        outputTokenLimit?: number;
        supportedGenerationMethods?: string[];
      }>;
      nextPageToken?: string;
    };

    for (const m of data.models ?? []) {
      const methods = m.supportedGenerationMethods ?? [];
      if (!methods.includes("generateContent")) continue;
      const rawId = (m.name ?? "").replace(/^models\//i, "").trim();
      if (!rawId) continue;

      if (
        /(embedding|imagen|veo|aqa|tts|native-audio|robotics|computer-use)/i.test(
          rawId
        )
      ) {
        continue;
      }

      allModels.push({
        id: rawId,
        displayName: m.displayName?.trim() || rawId,
        description: m.description?.trim() || "Gemini generative model",
        inputTokenLimit: m.inputTokenLimit,
        outputTokenLimit: m.outputTokenLimit,
        provider: "gemini",
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  const rankModel = (id: string): number => {
    if (id === "gemini-2.5-flash") return 0;
    if (id === "gemini-2.5-pro") return 1;
    if (/^gemini-3/i.test(id)) return 2;
    if (/^gemini-2\.5/i.test(id)) return 3;
    if (/^gemini-2\.0/i.test(id)) return 4;
    if (/^gemini-flash-latest/i.test(id)) return 5;
    if (/^gemini-pro-latest/i.test(id)) return 6;
    if (/^gemini-1\.5/i.test(id)) return 7;
    if (/^gemini/i.test(id)) return 8;
    return 9;
  };

  allModels.sort((a, b) => {
    const diff = rankModel(a.id) - rankModel(b.id);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });

  return allModels;
}

/**
 * Queries Anthropic's official Models API to verify the user's Claude account key
 * and return every Claude model accessible on their account.
 */
export async function fetchAvailableClaudeModels(
  rawApiKey?: string | null
): Promise<DiscoveredModel[]> {
  const apiKey = resolveClaudeApiKey(rawApiKey);
  if (!apiKey) {
    throw new Error("Enter your Anthropic Claude API key to verify your account.");
  }

  const res = await fetch("https://api.anthropic.com/v1/models?limit=100", {
    method: "GET",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const apiMsg =
      errBody?.error?.message ||
      (res.status === 401 || res.status === 403
        ? "Your Claude API key was rejected. Check your Anthropic Console key and try again."
        : `Anthropic API returned status ${res.status}.`);
    throw new Error(apiMsg);
  }

  const data = (await res.json()) as {
    data?: Array<{
      id?: string;
      display_name?: string;
      created_at?: string;
    }>;
  };

  const models: DiscoveredModel[] = (data.data ?? [])
    .filter((m) => Boolean(m.id))
    .map((m) => ({
      id: m.id!,
      displayName: m.display_name?.trim() || m.id!,
      description: "Anthropic Claude model",
      provider: "claude" as const,
    }));

  const rankClaude = (id: string): number => {
    if (/sonnet-4/i.test(id)) return 0;
    if (/opus-4/i.test(id)) return 1;
    if (/3-7-sonnet/i.test(id)) return 2;
    if (/3-5-sonnet/i.test(id)) return 3;
    if (/haiku/i.test(id)) return 4;
    return 5;
  };

  models.sort((a, b) => {
    const diff = rankClaude(a.id) - rankClaude(b.id);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });

  return models.length > 0 ? models : SUGGESTED_CLAUDE_MODELS;
}

/**
 * Verifies an OpenAI-compatible open-source provider key (Groq, OpenRouter, DeepSeek,
 * Together, Fireworks, Cerebras, etc.) and returns all chat-capable models.
 */
export async function fetchAvailableOpenSourceModels(params: {
  baseUrl?: string | null;
  apiKey?: string | null;
}): Promise<DiscoveredModel[]> {
  const baseUrl = sanitizeOpenSourceBaseUrl(params.baseUrl);
  const apiKey = resolveOpenSourceApiKey(params.apiKey);
  if (!apiKey) {
    throw new Error("Enter your API key to verify and load open-source models.");
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
  };
  if (baseUrl.includes("openrouter.ai")) {
    headers["HTTP-Referer"] = "https://aralin.vercel.app";
    headers["X-Title"] = "Aralin Study Room";
  }

  const res = await fetch(`${baseUrl}/models`, {
    method: "GET",
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const apiMsg =
      errBody?.error?.message ||
      (res.status === 401 || res.status === 403
        ? "API key was rejected by this provider. Double-check your key and endpoint URL."
        : `Provider returned status ${res.status}.`);
    throw new Error(apiMsg);
  }

  const data = (await res.json()) as {
    data?: Array<{
      id?: string;
      name?: string;
      description?: string;
      context_length?: number;
      context_window?: number;
    }>;
  };

  const rawList = Array.isArray(data.data) ? data.data : [];
  const filtered: DiscoveredModel[] = [];

  for (const m of rawList) {
    const id = m.id?.trim();
    if (!id) continue;
    if (/(whisper|tts|audio|guard|embed|moderation|image|flux|sdxl|dall-e|rerank)/i.test(id)) {
      continue;
    }
    filtered.push({
      id,
      displayName: m.name?.trim() || id,
      description: m.description?.trim() || "Open-source chat model",
      inputTokenLimit: m.context_length ?? m.context_window,
      provider: "opensource",
    });
  }

  const rankOpen = (id: string): number => {
    if (/:free$/i.test(id) && /(llama-3\.3|deepseek-r1|qwen3|gemma-3)/i.test(id)) return 0;
    if (/llama-3\.3-70b/i.test(id)) return 1;
    if (/qwen3|qwen-3|qwen2\.5-72b/i.test(id)) return 2;
    if (/deepseek-r1|deepseek-chat|deepseek-v3/i.test(id)) return 3;
    if (/gemma-3|gemma-2/i.test(id)) return 4;
    if (/llama-3/i.test(id)) return 5;
    if (/:free$/i.test(id)) return 6;
    return 7;
  };

  filtered.sort((a, b) => {
    const diff = rankOpen(a.id) - rankOpen(b.id);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });

  if (filtered.length > 0) return filtered;

  const matchedPreset = OPENSOURCE_PRESETS.find((p) =>
    baseUrl.startsWith(p.baseUrl)
  );
  return matchedPreset ? matchedPreset.suggestedModels : SUGGESTED_OPENSOURCE_MODELS;
}
