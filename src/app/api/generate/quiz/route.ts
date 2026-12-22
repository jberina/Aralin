import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { languageCodeSchema, sourceChunkSchema } from "@/lib/ai/schemas";
import { AiConfigurationError, generateLessonQuiz } from "@/lib/ai/generate";
import { extractGeminiCredentialsFromHeaders } from "@/lib/ai/provider";
import { verifyGenerationToken } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  generationToken: z.string().min(10),
  lessonId: z.string().min(3),
  language: languageCodeSchema,
  title: z.string().optional(),
  chunks: z.array(sourceChunkSchema).min(1).max(60),
});

export async function POST(request: NextRequest) {
  try {
    const json = await request.json().catch(() => null);
    const parsed = requestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload for quiz generation." },
        { status: 400 }
      );
    }

    const tokenCheck = await verifyGenerationToken(
      request,
      parsed.data.generationToken,
      "quiz"
    );
    if (!tokenCheck.valid) {
      return NextResponse.json({ error: tokenCheck.reason }, { status: 403 });
    }

    const creds = extractGeminiCredentialsFromHeaders(request.headers);
    const questions = await generateLessonQuiz(
      parsed.data.chunks,
      parsed.data.language,
      parsed.data.lessonId,
      parsed.data.title,
      creds
    );

    return NextResponse.json({ questions });
  } catch (err) {
    if (err instanceof AiConfigurationError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to build quiz questions.",
      },
      { status: 500 }
    );
  }
}
