import { createGoogleGenerativeAI } from "@ai-sdk/google";

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export interface GeminiAuthCredentials {
  apiKey?: string | null;
  oauthToken?: string | null;
  model?: string | null;
}

export interface DiscoveredGeminiModel {
  id: string; // e.g. "gemini-2.5-flash"
  displayName: string;
  description: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  version?: string;
}

/**
 * Curated fallback list shown if a user selects a model manually or while loading.
 * Any valid model ID returned by Google's API (or typed in manually) is accepted.
 */
export const SUGGESTED_GEMINI_MODELS: DiscoveredGeminiModel[] = [
  {
    id: "gemini-2.5-flash",
    displayName: "Gemini 2.5 Flash",
    description: "Fast, well-balanced reasoning for summaries, flashcards, and quizzes.",
  },
  {
    id: "gemini-2.5-pro",
    displayName: "Gemini 2.5 Pro",
    description: "Deep reasoning for dense technical papers and complex exams.",
  },
  {
    id: "gemini-2.5-flash-lite",
    displayName: "Gemini 2.5 Flash-Lite",
    description: "Lightweight and rapid generation for quick notes.",
  },
  {
    id: "gemini-2.0-flash",
    displayName: "Gemini 2.0 Flash",
    description: "Reliable multimodal model with fast responses.",
  },
];

export function sanitizeModelId(raw?: string | null): string {
  const trimmed = raw?.trim().replace(/^models\//i, "") ?? "";
  if (trimmed && /^[a-zA-Z0-9._:-]{2,80}$/.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_GEMINI_MODEL;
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

export function resolveGeminiCredentials(
  creds?: GeminiAuthCredentials
): {
  mode: "oauth" | "api_key" | "none";
  apiKey: string | null;
  oauthToken: string | null;
  modelId: string;
} {
  const modelId = sanitizeModelId(creds?.model);
  const oauth = creds?.oauthToken?.trim() ?? "";
  if (oauth.length >= 20) {
    return { mode: "oauth", apiKey: null, oauthToken: oauth, modelId };
  }

  const apiKey = resolveGeminiApiKey(creds?.apiKey);
  if (apiKey) {
    return { mode: "api_key", apiKey, oauthToken: null, modelId };
  }

  return { mode: "none", apiKey: null, oauthToken: null, modelId };
}

export function isAiProviderConfigured(creds?: GeminiAuthCredentials | string | null): boolean {
  if (typeof creds === "string" || creds === null || creds === undefined) {
    return resolveGeminiApiKey(creds) !== null;
  }
  return resolveGeminiCredentials(creds).mode !== "none";
}

/**
 * Extracts user-supplied Gemini credentials + selected model from request headers.
 */
export function extractGeminiCredentialsFromHeaders(
  headers: Headers
): GeminiAuthCredentials {
  const apiKey = headers.get("x-gemini-api-key")?.trim() || null;
  const oauthToken = headers.get("x-gemini-oauth-token")?.trim() || null;
  const model = headers.get("x-gemini-model")?.trim() || null;
  return { apiKey, oauthToken, model };
}

/**
 * Creates a Vercel AI SDK Google Generative AI model instance accepting ANY model ID
 * via either API key or Google OAuth access token.
 */
export function getStudyModel(creds?: GeminiAuthCredentials) {
  const resolved = resolveGeminiCredentials(creds);
  if (resolved.mode === "oauth" && resolved.oauthToken) {
    const provider = createGoogleGenerativeAI({
      apiKey: "oauth-bearer",
      headers: {
        Authorization: `Bearer ${resolved.oauthToken}`,
      },
    });
    return provider(resolved.modelId);
  }

  const provider = createGoogleGenerativeAI(
    resolved.apiKey ? { apiKey: resolved.apiKey } : {}
  );
  return provider(resolved.modelId);
}

/**
 * Queries Google's official Generative Language API for every model accessible
 * by the signed-in Gemini account / key that supports text generation.
 */
export async function fetchAvailableGeminiModels(
  creds: GeminiAuthCredentials
): Promise<DiscoveredGeminiModel[]> {
  const resolved = resolveGeminiCredentials(creds);
  if (resolved.mode === "none") {
    throw new Error("Connect your Gemini account first to load available models.");
  }

  const allModels: DiscoveredGeminiModel[] = [];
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
    if (resolved.mode === "oauth" && resolved.oauthToken) {
      fetchHeaders.Authorization = `Bearer ${resolved.oauthToken}`;
    } else if (resolved.apiKey) {
      url.searchParams.set("key", resolved.apiKey);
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
        version?: string;
        supportedGenerationMethods?: string[];
      }>;
      nextPageToken?: string;
    };

    for (const m of data.models ?? []) {
      const methods = m.supportedGenerationMethods ?? [];
      if (!methods.includes("generateContent")) continue;
      const rawId = (m.name ?? "").replace(/^models\//i, "").trim();
      if (!rawId) continue;

      // Skip pure embedding / audio-only / image-only / veo video models that can't generate study JSON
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
        version: m.version,
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  // Sort newest and most capable study models to the top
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
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  return allModels;
}
