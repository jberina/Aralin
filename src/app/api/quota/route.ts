import { NextRequest, NextResponse } from "next/server";
import { getGuestQuotaStatus } from "@/lib/security/rate-limit";
import {
  DEFAULT_CLAUDE_MODEL,
  DEFAULT_GEMINI_MODEL,
  extractCloudCredentialsFromHeaders,
  isCloudCredentialsValid,
  sanitizeModelId,
} from "@/lib/ai/provider";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const quota = await getGuestQuotaStatus(request);
  const { requestedProvider, cloud } = extractCloudCredentialsFromHeaders(
    request.headers
  );
  const aiConfigured =
    requestedProvider === "local" || isCloudCredentialsValid(cloud);
  const fallbackModel =
    cloud.provider === "claude" ? DEFAULT_CLAUDE_MODEL : DEFAULT_GEMINI_MODEL;

  return NextResponse.json({
    ...quota,
    aiConfigured,
    provider: requestedProvider,
    model: sanitizeModelId(cloud.model, fallbackModel),
    googleOAuthEnabled: Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim()),
  });
}
