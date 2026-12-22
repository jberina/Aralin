import { NextRequest, NextResponse } from "next/server";
import {
  extractGeminiCredentialsFromHeaders,
  fetchAvailableGeminiModels,
} from "@/lib/ai/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Validates the user's Gemini account credentials (API key or Google OAuth access token)
 * and returns every generative model accessible by their account.
 */
export async function POST(request: NextRequest) {
  try {
    const headerCreds = extractGeminiCredentialsFromHeaders(request.headers);
    const body = (await request.json().catch(() => null)) as {
      apiKey?: string;
      oauthToken?: string;
    } | null;

    const creds = {
      apiKey: body?.apiKey?.trim() || headerCreds.apiKey,
      oauthToken: body?.oauthToken?.trim() || headerCreds.oauthToken,
    };

    if (!creds.apiKey && !creds.oauthToken) {
      return NextResponse.json(
        {
          error:
            "Provide your Gemini API key or sign in with Google to verify your account.",
        },
        { status: 400 }
      );
    }

    const models = await fetchAvailableGeminiModels(creds);
    return NextResponse.json({
      connected: true,
      count: models.length,
      models,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Could not verify your Gemini account.";
    return NextResponse.json({ error: message, connected: false }, { status: 401 });
  }
}
