import { NextRequest, NextResponse } from "next/server";
import { getGuestQuotaStatus } from "@/lib/security/rate-limit";
import {
  extractGeminiCredentialsFromHeaders,
  isAiProviderConfigured,
  sanitizeModelId,
} from "@/lib/ai/provider";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const quota = await getGuestQuotaStatus(request);
  const creds = extractGeminiCredentialsFromHeaders(request.headers);
  const aiConfigured = isAiProviderConfigured(creds);

  return NextResponse.json({
    ...quota,
    aiConfigured,
    model: sanitizeModelId(creds.model),
    googleOAuthEnabled: Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim()),
  });
}
