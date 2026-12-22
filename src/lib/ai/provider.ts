import { createGoogleGenerativeAI } from "@ai-sdk/google";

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

export function isAiProviderConfigured(overrideApiKey?: string | null): boolean {
  return resolveGeminiApiKey(overrideApiKey) !== null;
}

// Single place to swap model/provider across the entire app
export function getStudyModel(overrideApiKey?: string | null) {
  const apiKey = resolveGeminiApiKey(overrideApiKey);
  const provider = createGoogleGenerativeAI(apiKey ? { apiKey } : {});
  return provider("gemini-2.5-flash");
}
