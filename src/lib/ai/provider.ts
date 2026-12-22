import { google } from "@ai-sdk/google";

// Single place to swap model/provider across the entire app
export function getStudyModel() {
  return google("gemini-2.5-flash");
}

export function isAiProviderConfigured(): boolean {
  return Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim());
}
