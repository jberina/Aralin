import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createAnthropic } from "@ai-sdk/anthropic";

export type CloudProviderKind = "gemini" | "claude";
export type AiProviderKind = "gemini" | "claude" | "local";
export type LocalAiEngine = "webgpu" | "ollama" | "extractive";

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
export const DEFAULT_CLAUDE_MODEL = "claude-sonnet-4-20250514";

export interface CloudAuthCredentials {
  provider: CloudProviderKind;
  geminiApiKey?: string | null;
  geminiOAuthToken?: string | null;
  claudeApiKey?: string | null;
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

export function sanitizeModelId(
  raw?: string | null,
  fallback: string = DEFAULT_GEMINI_MODEL
): string {
  const trimmed = raw?.trim().replace(/^models\//i, "") ?? "";
  if (trimmed && /^[a-zA-Z0-9._:/-]{2,100}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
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

export function isCloudCredentialsValid(creds?: CloudAuthCredentials): boolean {
  if (!creds) {
    return resolveGeminiApiKey() !== null || resolveClaudeApiKey() !== null;
  }
  if (creds.provider === "claude") {
    return resolveClaudeApiKey(creds.claudeApiKey) !== null;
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

  const cloudProvider: CloudProviderKind =
    rawProvider === "claude" || (!rawProvider && Boolean(claudeApiKey) && !geminiApiKey && !geminiOAuthToken)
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
 * Creates a Vercel AI SDK model for either Gemini or Claude accepting ANY valid model ID.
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
