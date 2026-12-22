import { NextRequest, NextResponse } from "next/server";
import { chunkSourceText, MIN_WORD_COUNT } from "@/lib/ingest/chunker";
import { extractTextFromFile, IngestionError } from "@/lib/ingest/extract";
import {
  attachQuotaCookie,
  consumeLessonQuotaAndIssueToken,
} from "@/lib/security/rate-limit";
import {
  extractGeminiCredentialsFromHeaders,
  isAiProviderConfigured,
  sanitizeModelId,
} from "@/lib/ai/provider";
import type { SourceType } from "@/lib/db/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const creds = extractGeminiCredentialsFromHeaders(request.headers);
    const hasUserAccount = Boolean(creds.apiKey || creds.oauthToken);

    if (!hasUserAccount && !isAiProviderConfigured(creds)) {
      return NextResponse.json(
        {
          error:
            "Sign in with your Gemini account before generating a new lesson.",
          code: "GEMINI_AUTH_REQUIRED",
        },
        { status: 401 }
      );
    }

    const contentType = request.headers.get("content-type") ?? "";
    let rawText = "";
    let sourceType: Extract<SourceType, "pdf" | "txt" | "md" | "paste"> = "paste";
    let fileName: string | undefined;
    let customTitle: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const titleField = formData.get("title");
      if (typeof titleField === "string" && titleField.trim()) {
        customTitle = titleField.trim().slice(0, 110);
      }

      if (file instanceof File && file.size > 0) {
        const extracted = await extractTextFromFile(file);
        rawText = extracted.text;
        sourceType = extracted.sourceType;
        fileName = extracted.fileName;
      } else {
        const textField = formData.get("text");
        if (typeof textField === "string") {
          rawText = textField;
          sourceType = "paste";
        }
      }
    } else {
      const body = (await request.json().catch(() => null)) as {
        text?: string;
        title?: string;
      } | null;
      if (body && typeof body.text === "string") {
        rawText = body.text;
      }
      if (body && typeof body.title === "string" && body.title.trim()) {
        customTitle = body.title.trim().slice(0, 110);
      }
    }

    const chunked = chunkSourceText(rawText, { fallbackTitle: fileName });
    if (chunked.wordCount < MIN_WORD_COUNT || chunked.chunks.length === 0) {
      return NextResponse.json(
        {
          error: `Add at least ${MIN_WORD_COUNT} words of notes so Aralin has enough material for citations, flashcards, and quiz questions.`,
          code: "TEXT_TOO_SHORT",
        },
        { status: 400 }
      );
    }

    const quotaCheck = await consumeLessonQuotaAndIssueToken(request);
    if (!quotaCheck.allowed) {
      return NextResponse.json(
        {
          error:
            "You have reached today's lesson limit. You can keep studying existing lessons or return after midnight UTC.",
          code: "QUOTA_EXCEEDED",
          quota: quotaCheck.quota,
        },
        { status: 429 }
      );
    }

    const response = NextResponse.json({
      title: customTitle || chunked.suggestedTitle,
      sourceType,
      chunks: chunked.chunks,
      wordCount: chunked.wordCount,
      truncated: chunked.truncated,
      generationToken: quotaCheck.generationToken,
      quota: quotaCheck.quota,
      model: sanitizeModelId(creds.model),
    });

    attachQuotaCookie(response, quotaCheck.cookieValue, quotaCheck.ttlSeconds);
    return response;
  } catch (err) {
    if (err instanceof IngestionError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message =
      err instanceof Error
        ? err.message
        : "Unexpected error while processing your notes.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
