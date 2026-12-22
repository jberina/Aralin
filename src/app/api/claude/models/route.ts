import { NextRequest, NextResponse } from "next/server";
import {
  extractCloudCredentialsFromHeaders,
  fetchAvailableClaudeModels,
} from "@/lib/ai/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const { cloud } = extractCloudCredentialsFromHeaders(request.headers);
    const body = (await request.json().catch(() => null)) as {
      apiKey?: string;
    } | null;

    const apiKey = body?.apiKey?.trim() || cloud.claudeApiKey;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Provide your Anthropic Claude API key to verify your account." },
        { status: 400 }
      );
    }

    const models = await fetchAvailableClaudeModels(apiKey);
    return NextResponse.json({
      connected: true,
      count: models.length,
      models,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not verify your Claude account.";
    return NextResponse.json({ error: message, connected: false }, { status: 401 });
  }
}
