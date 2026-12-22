import { NextRequest, NextResponse } from "next/server";
import { getGuestQuotaStatus } from "@/lib/security/rate-limit";
import { isAiProviderConfigured } from "@/lib/ai/provider";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const quota = await getGuestQuotaStatus(request);
  const overrideKey = request.headers.get("x-gemini-api-key");
  const aiConfigured = isAiProviderConfigured(overrideKey);

  return NextResponse.json({
    ...quota,
    aiConfigured,
    provider: aiConfigured ? "gemini" : "local",
  });
}
