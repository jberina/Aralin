import { describe, expect, it } from "vitest";
import { extractJsonBlock, gradeShortAnswerLocally, sanitizeSourceIds } from "./generate";
import {
  DEFAULT_CLAUDE_MODEL,
  DEFAULT_GEMINI_MODEL,
  extractCloudCredentialsFromHeaders,
  isCloudCredentialsValid,
  resolveClaudeApiKey,
  resolveGeminiApiKey,
  sanitizeModelId,
} from "./provider";
import {
  buildExtractiveFlashcards,
  buildExtractiveQuiz,
  buildExtractiveSummary,
} from "./local-ai";
import type { SourceChunk } from "@/lib/db/types";

const SAMPLE_CHUNKS: SourceChunk[] = [
  {
    id: "s1",
    index: 0,
    heading: "Glycolysis",
    text: "Glycolysis is the ten-step cytosolic pathway that breaks one glucose molecule into two pyruvate molecules. It produces a net gain of 2 ATP and 2 NADH without requiring oxygen.",
  },
  {
    id: "s2",
    index: 1,
    heading: "Electron Transport Chain",
    text: "Electron Transport Chain refers to inner mitochondrial membrane complexes that transfer electrons from NADH and FADH2 to oxygen. Complexes I, III, and IV pump protons into the intermembrane space to drive ATP synthase.",
  },
];

describe("AI grounding, multi-provider credentials, and hybrid local engine", () => {
  it("strips invalid/hallucinated chunk IDs and falls back cleanly", () => {
    const valid = new Set(["s1", "s2", "s3"]);
    expect(sanitizeSourceIds(["[s2]", "s99", "s2", "s1"], valid, "s1")).toEqual([
      "s2",
      "s1",
    ]);
    expect(sanitizeSourceIds(["s999"], valid, "s1")).toEqual(["s1"]);
  });

  it("extracts raw JSON blocks cleanly from fenced or prose-wrapped output", () => {
    expect(extractJsonBlock('```json\n{"score": 90}\n```')).toEqual({
      score: 90,
    });
    expect(extractJsonBlock('Here is the result: {"ok": true} done.')).toEqual({
      ok: true,
    });
  });

  it("grades English and Filipino short answers accurately against rubric points", () => {
    const enResult = gradeShortAnswerLocally({
      language: "en",
      rubricPoints: [
        "Electron carriers NADH and FADH2 transfer electrons toward oxygen",
        "Complexes I, III, and IV pump protons into the intermembrane space",
        "Protons flow back through ATP synthase to phosphorylate ADP into ATP",
      ],
      studentAnswer:
        "NADH and FADH2 pass electrons along the chain to oxygen. Complexes I, III, and IV pump protons into the intermembrane space, and those protons flow back through ATP synthase to phosphorylate ADP into ATP.",
    });

    expect(enResult.score).toBe(100);
    expect(enResult.matchedPoints).toHaveLength(3);
    expect(enResult.missedPoints).toHaveLength(0);
    expect(enResult.gradedBy).toBe("local_rubric");

    const filResult = gradeShortAnswerLocally({
      language: "fil",
      rubricPoints: [
        "Pumayag sina Aguinaldo na magpatapon sa Hong Kong kapalit ng 800,000 piso at reporma",
        "Walang lubos na pagtitiwala ang magkabilang panig",
      ],
      studentAnswer:
        "Pumayag si Aguinaldo na magpatapon sa Hong Kong kapalit ng 800,000 piso at reporma.",
    });

    expect(filResult.score).toBe(50);
    expect(filResult.matchedPoints).toHaveLength(1);
    expect(filResult.missedPoints).toHaveLength(1);
  });

  it("accepts all valid Gemini, Claude, and custom model IDs and validates credentials", () => {
    expect(sanitizeModelId("gemini-2.5-pro")).toBe("gemini-2.5-pro");
    expect(sanitizeModelId("models/gemini-3-pro-preview")).toBe(
      "gemini-3-pro-preview"
    );
    expect(sanitizeModelId("claude-opus-4-20250514", DEFAULT_CLAUDE_MODEL)).toBe(
      "claude-opus-4-20250514"
    );
    expect(sanitizeModelId("")).toBe(DEFAULT_GEMINI_MODEL);
    expect(sanitizeModelId("bad model / with spaces")).toBe(
      DEFAULT_GEMINI_MODEL
    );

    expect(resolveGeminiApiKey("AIzaSyDummyKey1234567890")).toBe(
      "AIzaSyDummyKey1234567890"
    );
    expect(resolveGeminiApiKey("short")).toBeNull();

    expect(resolveClaudeApiKey("sk-ant-api03-valid-sample-key")).toBe(
      "sk-ant-api03-valid-sample-key"
    );
    expect(resolveClaudeApiKey("short")).toBeNull();

    expect(
      isCloudCredentialsValid({
        provider: "gemini",
        geminiOAuthToken: "ya29.a0AfH6SMC_valid_oauth_access_token_sample",
        model: "gemini-2.5-pro",
      })
    ).toBe(true);

    expect(
      isCloudCredentialsValid({
        provider: "claude",
        claudeApiKey: "sk-ant-api03-valid-sample-key",
        model: "claude-sonnet-4-20250514",
      })
    ).toBe(true);

    const claudeHeaders = new Headers({
      "x-ai-provider": "claude",
      "x-claude-api-key": "sk-ant-api03-valid-sample-key",
      "x-ai-model": "claude-3-7-sonnet-20250219",
    });
    const extractedClaude = extractCloudCredentialsFromHeaders(claudeHeaders);
    expect(extractedClaude.requestedProvider).toBe("claude");
    expect(extractedClaude.cloud.provider).toBe("claude");
    expect(extractedClaude.cloud.model).toBe("claude-3-7-sonnet-20250219");

    const localHeaders = new Headers({
      "x-ai-provider": "local",
    });
    const extractedLocal = extractCloudCredentialsFromHeaders(localHeaders);
    expect(extractedLocal.requestedProvider).toBe("local");
  });

  it("generates citation-grounded extractive summaries, flashcards, and quizzes offline", () => {
    const summary = buildExtractiveSummary(
      SAMPLE_CHUNKS,
      "en",
      "Cellular Respiration"
    );
    expect(summary.tldr.length).toBeGreaterThan(20);
    expect(summary.sections.length).toBeGreaterThan(0);
    expect(summary.definitions.length).toBeGreaterThan(0);
    expect(summary.sections[0].bullets[0].sourceIds).toEqual(["s1"]);

    const cards = buildExtractiveFlashcards(SAMPLE_CHUNKS, "en");
    expect(cards.length).toBeGreaterThanOrEqual(2);
    expect(cards.every((c) => c.sourceIds.length > 0)).toBe(true);

    const quiz = buildExtractiveQuiz(SAMPLE_CHUNKS, "en", "lesson-test");
    expect(quiz.some((q) => q.type === "mcq")).toBe(true);
    expect(quiz.some((q) => q.type === "short_answer")).toBe(true);
  });
});
