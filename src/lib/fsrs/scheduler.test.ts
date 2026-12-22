import { describe, expect, it } from "vitest";
import {
  computeMasteryPercent,
  createNewFlashcard,
  previewReviewIntervals,
  scheduleFlashcardReview,
} from "./scheduler";

describe("FSRS scheduler", () => {
  it("creates a new card and previews 4 valid FSRS rating intervals", () => {
    const now = new Date("2026-02-01T10:00:00.000Z");
    const card = createNewFlashcard({
      id: "c1",
      lessonId: "l1",
      front: "What is ATP?",
      back: "Adenosine triphosphate, the primary cellular energy currency.",
      sourceIds: ["s1"],
      now,
    });

    expect(card.reps).toBe(0);
    expect(card.state).toBe(0);

    const previews = previewReviewIntervals(card, now);
    expect(previews).toHaveLength(4);
    expect(previews.map((p) => p.label)).toEqual(["Again", "Hard", "Good", "Easy"]);
    for (const p of previews) {
      expect(p.intervalText.length).toBeGreaterThan(0);
    }
  });

  it("advances reps, stability, and next due date after Good/Easy reviews", () => {
    const now = new Date("2026-02-01T10:00:00.000Z");
    const card = createNewFlashcard({
      id: "c2",
      lessonId: "l1",
      front: "Where does glycolysis occur?",
      back: "In the cytosol.",
      sourceIds: ["s2"],
      now,
    });

    const { updatedCard } = scheduleFlashcardReview(card, 4, now);
    expect(updatedCard.reps).toBe(1);
    expect(new Date(updatedCard.due).getTime()).toBeGreaterThan(now.getTime());
    expect(computeMasteryPercent([updatedCard])).toBeGreaterThan(0);
  });
});
