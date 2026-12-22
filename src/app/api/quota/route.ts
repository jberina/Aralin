import { NextRequest, NextResponse } from "next/server";
import { getGuestQuotaStatus } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const quota = await getGuestQuotaStatus(request);
  const aiConfigured = Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim());

  return NextResponse.json({
    ...quota,
    aiConfigured,
  });
}
