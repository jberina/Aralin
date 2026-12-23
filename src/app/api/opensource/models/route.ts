import { NextRequest, NextResponse } from "next/server";
import {
  extractCloudCredentialsFromHeaders,
  fetchAvailableOpenSourceModels,
} from "@/lib/ai/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      apiKey?: string;
      baseUrl?: string;
    };
    const { cloud } = extractCloudCredentialsFromHeaders(request.headers);

    const apiKey = body.apiKey?.trim() || cloud.openSourceApiKey || null;
    const baseUrl = body.baseUrl?.trim() || cloud.openSourceBaseUrl || null;

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Enter your Open Source provider API key (Groq, OpenRouter, DeepSeek, or Custom).",
        },
        { status: 400 }
      );
    }

    const models = await fetchAvailableOpenSourceModels({ baseUrl, apiKey });
    return NextResponse.json({
      models,
      count: models.length,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Could not verify Open Source provider credentials.";
    const status = /rejected|invalid|401|403/i.test(message) ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
