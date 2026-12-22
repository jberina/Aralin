import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { languageCodeSchema, sourceChunkSchema } from "@/lib/ai/schemas";
import { gradeShortAnswer } from "@/lib/ai/generate";
import { checkAndConsumeGradeQuota } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gradeRequestSchema = z.object({
  questionPrompt: z.string().min(5),
  modelAnswer: z.string().default(""),
  rubricPoints: z.array(z.string().min(2)).min(1).max(8),
  studentAnswer: z.string().min(4).max(4000),
  language: languageCodeSchema,
  isSample: z.boolean().optional(),
  supportingChunks: z.array(sourceChunkSchema).max(6).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const json = await request.json().catch(() => null);
    const parsed = gradeRequestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid short-answer response to grade." },
        { status: 400 }
      );
    }

    // Sample lessons grade locally with 0 API calls and do not consume AI grade quota
    if (!parsed.data.isSample) {
      const limitCheck = await checkAndConsumeGradeQuota(request);
      if (!limitCheck.allowed) {
        return NextResponse.json(
          {
            error:
              "You have reached today's short-answer grading quota. Please try again after midnight UTC.",
            resetAt: limitCheck.resetAt,
          },
          { status: 429 }
        );
      }
    }

    const result = await gradeShortAnswer(parsed.data);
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
