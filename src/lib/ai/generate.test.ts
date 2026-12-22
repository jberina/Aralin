import { describe, expect, it } from "vitest";
import { gradeShortAnswerLocally, sanitizeSourceIds } from "./generate";
import {
  buildLocalFlashcards,
  buildLocalLessonSummary,
  buildLocalQuiz,
} from "./local-generator";
import { resolveGeminiApiKey } from "./provider";
import type { SourceChunk } from "@/lib/db/types";

describe("AI grounding, provider resolution, and local fallbacks", () => {
  it("strips invalid/hallucinated chunk IDs and falls back cleanly", () => {
    const valid = new Set(["s1", "s2", "s3"]);
    expect(sanitizeSourceIds(["[s2]", "s99", "s2", "s1"], valid, "s1")).toEqual([
      "s2",
      "s1",
    ]);
    expect(sanitizeSourceIds(["s999"], valid, "s1")).toEqual(["s1"]);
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

  it("resolves override Gemini API keys cleanly", () => {
    expect(resolveGeminiApiKey("AIzaSyDummyKey1234567890")).toBe(
      "AIzaSyDummyKey1234567890"
    );
    expect(resolveGeminiApiKey("short")).toBeNull();
  });

  it("builds valid citation-linked local summary, flashcards, and quiz when no key is set", () => {
    const chunks: SourceChunk[] = [
      {
        id: "s1",
        index: 0,
        heading: "Photosynthesis Overview",
        text: "Photosynthesis is the metabolic process through which plants convert light energy into chemical energy stored in glucose. It takes place inside chloroplasts using chlorophyll pigments.",
      },
      {
        id: "s2",
        index: 1,
        heading: "Calvin Cycle",
        text: "The Calvin cycle occurs in the stroma of chloroplasts and fixes carbon dioxide into organic sugars using ATP and NADPH produced during the light-dependent reactions.",
      },
    ];
    const valid = new Set(["s1", "s2"]);

    const summary = buildLocalLessonSummary(chunks, "en", "Photosynthesis");
    expect(summary.tldr.length).toBeGreaterThan(20);
    expect(summary.sections.length).toBeGreaterThanOrEqual(1);
    for (const sec of summary.sections) {
      for (const b of sec.bullets) {
        expect(b.sourceIds.every((id) => valid.has(id))).toBe(true);
      }
    }

    const cards = buildLocalFlashcards(chunks, "en");
    expect(cards.length).toBeGreaterThanOrEqual(2);
    for (const c of cards) {
      expect(c.sourceIds.every((id) => valid.has(id))).toBe(true);
    }

    const quiz = buildLocalQuiz(chunks, "en", "lesson-test");
    expect(quiz.some((q) => q.type === "mcq")).toBe(true);
    expect(quiz.some((q) => q.type === "short_answer")).toBe(true);
  });
});
