import { describe, expect, it } from "vitest";
import {
  extractJsonBlock,
  gradeShortAnswerLocally,
  sanitizeSourceIds,
  stripReasoningTags,
} from "./generate";
import {
  DEFAULT_CLAUDE_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENSOURCE_MODEL,
  extractCloudCredentialsFromHeaders,
  isCloudCredentialsValid,
  resolveClaudeApiKey,
  resolveGeminiApiKey,
  resolveOpenSourceApiKey,
  sanitizeModelId,
  sanitizeOpenSourceBaseUrl,
} from "./provider";
import {
  buildExtractiveFlashcards,
  buildExtractiveQuiz,
  buildExtractiveSummary,
  CURATED_WEBGPU_MODELS,
  fitChunksToLocalContext,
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

describe("AI grounding, multi-provider credentials, and open-source local/cloud engine", () => {
  it("strips invalid/hallucinated chunk IDs and falls back cleanly", () => {
    const valid = new Set(["s1", "s2", "s3"]);
    expect(sanitizeSourceIds(["[s2]", "s99", "s2", "s1"], valid, "s1")).toEqual([
      "s2",
      "s1",
    ]);
    expect(sanitizeSourceIds(["s999"], valid, "s1")).toEqual(["s1"]);
  });

  it("strips <think> reasoning blocks (Qwen3/DeepSeek-R1) and extracts raw JSON cleanly", () => {
    expect(
      stripReasoningTags("<think>step 1\nstep 2</think>\n{\"score\": 95}")
    ).toBe('{"score": 95}');
    expect(
      extractJsonBlock(
        "<think>Let me analyze the rubric carefully...</think>\n```json\n{\"score\": 90}\n```"
      )
    ).toEqual({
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

  it("accepts Gemini, Claude, and Open Source model IDs and validates credentials & URLs", () => {
    expect(sanitizeModelId("gemini-2.5-pro")).toBe("gemini-2.5-pro");
    expect(sanitizeModelId("models/gemini-3-pro-preview")).toBe(
      "gemini-3-pro-preview"
    );
    expect(sanitizeModelId("claude-opus-4-20250514", DEFAULT_CLAUDE_MODEL)).toBe(
      "claude-opus-4-20250514"
    );
    expect(
      sanitizeModelId(
        "meta-llama/llama-3.3-70b-instruct:free",
        DEFAULT_OPENSOURCE_MODEL
      )
    ).toBe("meta-llama/llama-3.3-70b-instruct:free");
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

    expect(resolveOpenSourceApiKey("gsk_valid_sample_groq_key_12345")).toBe(
      "gsk_valid_sample_groq_key_12345"
    );
    expect(sanitizeOpenSourceBaseUrl("https://api.groq.com/openai/v1/")).toBe(
      "https://api.groq.com/openai/v1"
    );
    expect(() =>
      sanitizeOpenSourceBaseUrl("http://169.254.169.254/latest")
    ).toThrow();

    expect(
      isCloudCredentialsValid({
        provider: "opensource",
        openSourceApiKey: "gsk_valid_sample_groq_key_12345",
        openSourceBaseUrl: "https://api.groq.com/openai/v1",
        model: "llama-3.3-70b-versatile",
      })
    ).toBe(true);

    const osHeaders = new Headers({
      "x-ai-provider": "opensource",
      "x-opensource-api-key": "gsk_valid_sample_groq_key_12345",
      "x-opensource-base-url": "https://api.groq.com/openai/v1",
      "x-ai-model": "qwen/qwen3-32b",
    });
    const extractedOs = extractCloudCredentialsFromHeaders(osHeaders);
    expect(extractedOs.requestedProvider).toBe("opensource");
    expect(extractedOs.cloud.provider).toBe("opensource");
    expect(extractedOs.cloud.model).toBe("qwen/qwen3-32b");
  });

  it("provides 3-tier 1.5B-9B WebGPU models and fits long PDFs to local context windows", () => {
    const tiers = new Set(CURATED_WEBGPU_MODELS.map((m) => m.tier));
    expect(tiers.has("compact")).toBe(true);
    expect(tiers.has("balanced")).toBe(true);
    expect(tiers.has("powerhouse")).toBe(true);
    expect(
      CURATED_WEBGPU_MODELS.some((m) => m.id === "Qwen3.5-9B-q4f16_1-MLC")
    ).toBe(true);

    const longChunks: SourceChunk[] = Array.from({ length: 30 }, (_, i) => ({
      id: `s${i + 1}`,
      index: i,
      text: "A".repeat(1200),
    }));
    const fitted = fitChunksToLocalContext(longChunks, 10000);
    expect(fitted.length).toBeLessThanOrEqual(14);
    expect(fitted[0].id).toBe("s1");
    expect(fitted[fitted.length - 1].id).toBe("s30");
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
