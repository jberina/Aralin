import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { languageCodeSchema, sourceChunkSchema } from "@/lib/ai/schemas";
import { gradeShortAnswer } from "@/lib/ai/generate";
import { extractCloudCredentialsFromHeaders } from "@/lib/ai/provider";
import { checkAndConsumeGradeQuota } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gradeRequestSchema = z.object({
  questionPrompt: z.string().min(5),
  modelAnswer: z.string().default(""),
  rubricPoints: z.array(z.string().min(2)).min(1).max(8),
  studentAnswer: z.string().min(4).max(4000),
  language: languageCodeSchema,
  supportingChunks: z.array(sourceChunkSchema).max(6).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const json = await request.json().catch(() => null);
    const parsed = gradeRequestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a short-answer response before grading." },
        { status: 400 }
      );
    }

    const { requestedProvider, cloud } = extractCloudCredentialsFromHeaders(
      request.headers
    );

    if (requestedProvider !== "local") {
      const limitCheck = await checkAndConsumeGradeQuota(request);
      if (!limitCheck.allowed) {
        return NextResponse.json(
          {
            error:
              "You have reached today's cloud grading limit. Try again after midnight UTC.",
            resetAt: limitCheck.resetAt,
          },
          { status: 429 }
        );
      }
    }

    const result = await gradeShortAnswer({
      ...parsed.data,
      creds: requestedProvider === "local" ? undefined : cloud,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unable to grade your response right now.",
      },
      { status: 500 }
    );
  }
}
