import { NextRequest, NextResponse } from "next/server";
import { getGuestQuotaStatus } from "@/lib/security/rate-limit";
import {
  DEFAULT_CLAUDE_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENSOURCE_MODEL,
  extractCloudCredentialsFromHeaders,
  getBuiltInFreeChain,
  isCloudCredentialsValid,
  sanitizeModelId,
} from "@/lib/ai/provider";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const quota = await getGuestQuotaStatus(request);
  const { requestedProvider, isByok, cloud } =
    extractCloudCredentialsFromHeaders(request.headers);

  const freeChain = getBuiltInFreeChain();
  const freeAiAvailable = freeChain.length > 0;
  const aiConfigured =
    requestedProvider === "local" || isCloudCredentialsValid(cloud);

  const fallbackModel =
    cloud.provider === "claude"
      ? DEFAULT_CLAUDE_MODEL
      : cloud.provider === "opensource"
        ? DEFAULT_OPENSOURCE_MODEL
        : DEFAULT_GEMINI_MODEL;

  return NextResponse.json({
    ...quota,
    aiConfigured,
    isByok,
    freeAiAvailable,
    freePrimaryModel: freeChain[0]?.label ?? null,
    freeFallbackAvailable: freeChain.length > 1,
    provider: requestedProvider,
    model:
      requestedProvider === "free"
        ? freeChain[0]?.label ?? "Free AI"
        : sanitizeModelId(cloud.model, fallbackModel),
    googleOAuthEnabled: Boolean(
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim()
    ),
  });
}
