import { describe, expect, it } from "vitest";
import { SAMPLE_LESSON_BUNDLES } from "./index";

describe("Preloaded sample lesson bundles integrity", () => {
  it("ships one EN and one FIL sample lesson with valid citations everywhere", () => {
    expect(SAMPLE_LESSON_BUNDLES).toHaveLength(2);
    const languages = SAMPLE_LESSON_BUNDLES.map((b) => b.lesson.language).sort();
    expect(languages).toEqual(["en", "fil"]);

    for (const bundle of SAMPLE_LESSON_BUNDLES) {
      const { lesson, flashcards, quizQuestions } = bundle;
      expect(lesson.isSample).toBe(true);
      expect(lesson.rawChunks.length).toBeGreaterThanOrEqual(6);
      expect(lesson.summary).not.toBeNull();

      const validIds = new Set(lesson.rawChunks.map((c) => c.id));

      // Verify summary citations
      for (const section of lesson.summary!.sections) {
        for (const bullet of section.bullets) {
          expect(bullet.sourceIds.length).toBeGreaterThan(0);
          for (const sid of bullet.sourceIds) {
            expect(validIds.has(sid)).toBe(true);
          }
        }
      }
      for (const def of lesson.summary!.definitions) {
        expect(def.sourceIds.length).toBeGreaterThan(0);
        for (const sid of def.sourceIds) {
          expect(validIds.has(sid)).toBe(true);
        }
      }
      for (const tk of lesson.summary!.examTakeaways) {
        expect(tk.sourceIds.length).toBeGreaterThan(0);
        for (const sid of tk.sourceIds) {
          expect(validIds.has(sid)).toBe(true);
        }
      }

      // Verify flashcards
      expect(flashcards.length).toBeGreaterThanOrEqual(8);
      for (const card of flashcards) {
        expect(card.lessonId).toBe(lesson.id);
        expect(card.front.length).toBeGreaterThan(5);
        expect(card.back.length).toBeGreaterThan(5);
        for (const sid of card.sourceIds) {
          expect(validIds.has(sid)).toBe(true);
        }
      }

      // Verify quiz questions (MCQ + short_answer)
      const mcqs = quizQuestions.filter((q) => q.type === "mcq");
      const shortAnswers = quizQuestions.filter((q) => q.type === "short_answer");
      expect(mcqs.length).toBeGreaterThanOrEqual(3);
      expect(shortAnswers.length).toBeGreaterThanOrEqual(2);

      for (const q of mcqs) {
        expect(q.options).toHaveLength(4);
        expect(q.correctOptionIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctOptionIndex).toBeLessThan(4);
        for (const sid of q.sourceIds) {
          expect(validIds.has(sid)).toBe(true);
        }
      }

      for (const q of shortAnswers) {
        expect(q.rubricPoints?.length ?? 0).toBeGreaterThanOrEqual(2);
        expect(q.modelAnswer?.length ?? 0).toBeGreaterThan(20);
        for (const sid of q.sourceIds) {
          expect(validIds.has(sid)).toBe(true);
        }
      }
    }
  });
});
